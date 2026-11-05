import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import { ServerStore } from './server/store';
import { DeterministicPolicyEngine } from './server/policyEngine';
import { aiAgentAdvisor } from './server/aiAdvisor';
import { ServerTransaction, ServerApprovalRequest, ServerPolicy, ServerAgent, AttackScenarioId } from './server/types';
import { paypalClient } from './server/paypal/client';
import { PayPalSettlementService } from './server/paypal/service';
import { buildPurchaseRequestFingerprint } from './server/idempotency';
import { AuthService, AuthUser } from './server/auth';
import { AttackSimulationService } from './server/attackSimulation';
import {
  boundedNumber,
  boundedString,
  corsPolicy,
  rateLimit,
  safeErrorBody,
  securityHeaders,
  stringArray
} from './server/security';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
app.set('trust proxy', process.env.PAYPILOT_TRUST_PROXY === '1' ? 1 : false);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(corsPolicy);
app.use(express.json({ limit: '256kb' }));
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'login',
  message: 'Too many login attempts. Try again in 15 minutes.'
}));
app.use('/api/webhooks/paypal', rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  keyPrefix: 'webhook'
}));
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  keyPrefix: 'api'
}));

const databasePath = process.env.PAYPILOT_DB_PATH === ':memory:'
  ? ':memory:'
  : (process.env.PAYPILOT_DB_PATH || path.join(process.cwd(), 'data', 'paypilot.sqlite'));
const serverStore = new ServerStore({ dbPath: databasePath });

const policyEngine = new DeterministicPolicyEngine(serverStore);
const paypalSettlementService = new PayPalSettlementService(serverStore);
const attackSimulationService = new AttackSimulationService(serverStore);
const authService = new AuthService();

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim() || undefined;
}

function authenticateRequest(req: Request, res: Response, next: () => void) {
  const user = authService.authenticate(extractBearerToken(req));
  if (!user) {
    return res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED',
      message: 'A valid bearer token is required for this endpoint.'
    });
  }
  (req as any).authUser = user;
  next();
}

function getAuthUser(req: Request): AuthUser {
  return (req as any).authUser as AuthUser;
}

function denyUnless(
  req: Request,
  res: Response,
  allowed: (user: AuthUser) => boolean,
  action: string,
  error: string
): boolean {
  const user = getAuthUser(req);
  if (allowed(user)) return true;

  serverStore.getAuditLedger().record({
    actorType: 'HUMAN_OPERATOR',
    actorName: `${user.name} (${user.role})`,
    action: 'Unauthorized Action Blocked',
    category: 'SECURITY_TRIGGER',
    severity: 'CRITICAL',
    details: `Role "${user.role}" attempted to ${action} without authorization.`
  });
  res.status(403).json({ success: false, error, code: 'FORBIDDEN' });
  return false;
}

// -----------------------------------------------------------------
// Health & Architecture Capabilities
// -----------------------------------------------------------------
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    app: 'PayPilot Autonomous Purchasing Platform',
    version: '3.0.0-paypal-sandbox',
    capabilities: {
      geminiConfigured: !!process.env.GEMINI_API_KEY,
      geminiModel: 'gemini-3.8-flash',
      deterministicSecurityEngine: 'v2.0-zero-trust',
      aiAuthority: 'STRICTLY_ADVISORY (Never authorizes financial transactions)',
      auditChainVerification: 'SHA-256-hash-chained',
      paypalIntegrationStatus: paypalClient.isConfigured() ? 'PAYPAL_SANDBOX_CONNECTED' : 'PAYPAL_UNCONFIGURED_HELD',
      livePaymentsActive: false
    },
    runtime: {
      persistence: databasePath === ':memory:' ? 'memory' : 'sqlite',
      authMode: authService.mode,
      paypalConfigured: paypalClient.isConfigured(),
      webhookConfigured: paypalClient.getConfigStatus().webhookConfigured,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      organizationSettings: serverStore.getOrganizationSettings()
    },
    paypalConfig: paypalClient.getConfigStatus(),
    systemTime: new Date().toISOString()
  });
});

// -----------------------------------------------------------------
// Authentication & Session Endpoints
// -----------------------------------------------------------------
app.get('/api/auth/mode', (req: Request, res: Response) => {
  res.json({
    success: true,
    ...authService.getModeInfo()
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  if (authService.mode !== 'demo') {
    return res.status(404).json({
      success: false,
      error: 'PASSWORD_LOGIN_DISABLED',
      message: 'Password login is disabled. Provide a production API bearer token.'
    });
  }

  const { email, password } = req.body || {};
  const session = authService.login(String(email || ''), String(password || ''), req.ip || '');
  if (!session) {
    return res.status(401).json({
      success: false,
      error: 'INVALID_CREDENTIALS',
      message: 'Invalid email or password.'
    });
  }

  res.json({ success: true, ...session });
});

app.get('/api/auth/me', (req: Request, res: Response) => {
  const user = authService.authenticate(extractBearerToken(req));
  if (!user) {
    return res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED'
    });
  }
  res.json({ success: true, user, mode: authService.mode });
});

// Every subsequent /api route requires a valid session except public webhooks.
app.use('/api', (req: Request, res: Response, next: () => void) => {
  if (req.path === '/webhooks/paypal') {
    return next();
  }
  return authenticateRequest(req, res, next);
});

// -----------------------------------------------------------------
// Primary Spend Request Pipeline (Full Phase 2 Architecture):
// Purchase request -> AI analyzes purchase -> AI generates intent ->
// Backend validates intent -> Deterministic engine evaluates ->
// Approved / Approval Required / Blocked -> Persist transaction & audit
// -----------------------------------------------------------------
app.post('/api/purchases/request', async (req: Request, res: Response) => {
  let activeIdempotencyKey: string | undefined;
  try {
    const {
      agentId,
      vendor,
      amount,
      currency = 'USD',
      category,
      rationale,
      idempotencyKey
    } = req.body;

    // Step 0: Input Sanitization & Validation
    const safeAgentId = boundedString(agentId, 120);
    const safeVendor = boundedString(vendor, 160);
    const safeCategory = boundedString(category, 120);
    const safeCurrency = boundedString(currency, 3)?.toUpperCase();
    const safeRationale = boundedString(rationale, 1000) || 'Autonomous procurement transaction.';
    const numAmount = boundedNumber(amount, 0.01, 100000);

    if (!safeAgentId) {
      return res.status(400).json({ success: false, error: 'INVALID_AGENT_ID' });
    }
    if (!safeVendor) {
      return res.status(400).json({ success: false, error: 'INVALID_VENDOR' });
    }
    if (numAmount === null) {
      return res.status(400).json({ success: false, error: 'INVALID_AMOUNT' });
    }
    if (!safeCategory) {
      return res.status(400).json({ success: false, error: 'INVALID_CATEGORY' });
    }
    if (!safeCurrency || !/^[A-Z]{3}$/.test(safeCurrency)) {
      return res.status(400).json({ success: false, error: 'INVALID_CURRENCY' });
    }
    if (idempotencyKey !== undefined && (typeof idempotencyKey !== 'string' || idempotencyKey.length > 128)) {
      return res.status(400).json({ success: false, error: 'INVALID_IDEMPOTENCY_KEY' });
    }

    // Step 0.5: Bind idempotency key to one canonical request and register the
    // attempt atomically so concurrent duplicates cannot both execute.
    const requestHash = buildPurchaseRequestFingerprint({
      agentId: safeAgentId,
      vendor: safeVendor,
      amount: numAmount,
      currency: safeCurrency,
      category: safeCategory,
      rationale: safeRationale
    });

    if (idempotencyKey && typeof idempotencyKey === 'string') {
      activeIdempotencyKey = idempotencyKey;
      const idempotency = serverStore.beginIdempotentRequest(idempotencyKey, requestHash);

      if (idempotency.state === 'MISMATCH') {
        return res.status(409).json({
          success: false,
          error: 'IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REQUEST',
          message: 'This idempotency key is already bound to a different purchase request.'
        });
      }

      if (idempotency.state === 'IN_FLIGHT') {
        return res.status(409).json({
          success: false,
          error: 'REQUEST_IN_PROGRESS',
          message: 'An identical request with this idempotency key is currently being processed.'
        });
      }

      if (idempotency.state === 'REPLAY') {
        return res.json({
          ...idempotency.response,
          _idempotentReplay: true
        });
      }
    }

    const agent = serverStore.getAgent(safeAgentId);

    // Step 1: AI Agent Intent Analysis (Strictly Advisory - Gemini never executes or authorizes)
    const intent = await aiAgentAdvisor.analyzeAndFormIntent({
      agentId: safeAgentId,
      agentName: agent?.name,
      agentRole: agent?.role,
      vendor: safeVendor,
      amount: numAmount,
      currency: safeCurrency,
      category: safeCategory,
      rationale: safeRationale,
      idempotencyKey
    });

    // Step 2: Deterministic Policy Engine Evaluation (Server Authoritative)
    const evaluation = policyEngine.evaluate(intent);

    const txId = `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const refNum = `PPLT-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    const txHash = `0x${crypto.randomBytes(4).toString('hex')}...${crypto.randomBytes(4).toString('hex')}`;
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);

    let createdTransaction: ServerTransaction | null = null;
    let createdApproval: ServerApprovalRequest | null = null;
    let settlementResult: any = null;

    // Persist an idempotent checkpoint as soon as side effects exist. This
    // prevents a retry from duplicating a transaction if a later step fails.
    const checkpointIdempotency = (approvalRequest: ServerApprovalRequest | null) => {
      if (!activeIdempotencyKey || !createdTransaction) return;
      serverStore.completeIdempotentRequest(activeIdempotencyKey, {
        success: true,
        requestId: intent.requestId,
        decision: evaluation.decision,
        passed: evaluation.passed,
        transaction: createdTransaction,
        approvalRequest
      });
    };

    if (evaluation.decision === 'APPROVED_AUTONOMOUSLY') {
      // 1. Persist completed transaction with initial state APPROVED
      createdTransaction = {
        id: txId,
        referenceNumber: refNum,
        timestamp: nowStr,
        agentId: intent.agentId,
        agentName: agent?.name || intent.agentId,
        agentRole: agent?.role || 'Procurement Agent',
        vendor: intent.vendor,
        category: intent.category,
        amount: intent.amount,
        currency: intent.currency,
        status: 'APPROVED_NOT_SETTLED',
        paymentState: 'APPROVED',
        paymentMethod: 'PAYPAL_SANDBOX_CARD',
        cardLast4: agent?.cardLast4 || '4491',
        rationale: intent.rationale,
        policyMatched: `${intent.category} Autonomous Threshold`,
        riskScore: intent.aiRiskScore || 12,
        decision: evaluation.decision,
        policyChecks: evaluation.checks,
        txHash,
        idempotencyKey,
        requestHash
      };

      serverStore.addTransaction(createdTransaction);
      checkpointIdempotency(null);

      // 2. Trigger PayPal Settlement Rails
      try {
        settlementResult = await paypalSettlementService.processSettlement(
          createdTransaction,
          agent?.name || intent.agentId
        );

        if (settlementResult?.settled && createdTransaction.paymentState === 'CAPTURED') {
          createdTransaction.status = 'COMPLETED';
        } else if (settlementResult?.warning) {
          createdTransaction.settlementWarning = settlementResult.warning;
          createdTransaction.status = 'APPROVED_NOT_SETTLED';
        }
      } catch (settlementErr: any) {
        const reason = settlementErr?.message || 'PayPal settlement failed';
        serverStore.markSettlementFailure(createdTransaction.id, reason);
        settlementResult = {
          settled: false,
          paymentState: 'FAILED',
          warning: reason
        };
      }

      // 3. Update agent spending & velocity exactly once for approved spend
      if (agent && createdTransaction.paymentState !== 'FAILED' && !createdTransaction.agentSpendApplied) {
        agent.monthlySpent += intent.amount;
        agent.totalTransactionsCount += 1;
        agent.lastActive = 'Just now';
        createdTransaction.agentSpendApplied = true;
        serverStore.recordAgentTransactionTimestamp(agent.id);
      }

      // 4. Record duplicate protection fingerprint
      const fingerprint = crypto.createHash('sha256')
        .update(`${intent.agentId}|${intent.vendor.toLowerCase()}|${intent.amount.toFixed(2)}|${intent.category.toLowerCase()}`)
        .digest('hex');
      serverStore.recordRequestFingerprint(fingerprint);

      // 5. Immutable-style audit log
      serverStore.getAuditLedger().record({
        actorType: 'AI_AGENT',
        actorName: agent?.name || intent.agentId,
        action: createdTransaction.status === 'COMPLETED'
          ? 'Autonomous Purchase Executed & Settled'
          : 'Autonomous Purchase Approved (Not Settled)',
        category: 'TRANSACTION',
        severity: createdTransaction.status === 'COMPLETED' ? 'INFO' : 'NOTICE',
        details: `Auto-approved $${intent.amount.toFixed(2)} at ${intent.vendor}. Policy Hash: ${evaluation.securityHash.slice(0, 12)}. Payment state: ${createdTransaction.paymentState}.`,
        metadata: {
          decision: evaluation.decision,
          txId,
          amount: intent.amount,
          vendor: intent.vendor,
          aiAdvisoryRisk: intent.aiRiskScore,
          paymentState: createdTransaction.paymentState,
          paypalOrderId: createdTransaction.paypalOrderId,
          paypalCaptureId: createdTransaction.paypalCaptureId,
          settlementWarning: createdTransaction.settlementWarning
        }
      });

    } else if (evaluation.decision === 'REQUIRES_HUMAN_APPROVAL') {
      // 1. Persist pending transaction
      createdTransaction = {
        id: txId,
        referenceNumber: refNum,
        timestamp: nowStr,
        agentId: intent.agentId,
        agentName: agent?.name || intent.agentId,
        agentRole: agent?.role || 'Procurement Agent',
        vendor: intent.vendor,
        category: intent.category,
        amount: intent.amount,
        currency: intent.currency,
        status: 'PENDING_APPROVAL',
        paymentState: 'PENDING_APPROVAL',
        paymentMethod: 'PAYPAL_SANDBOX_CARD',
        cardLast4: agent?.cardLast4 || '4491',
        rationale: intent.rationale,
        policyMatched: evaluation.escalationReasons[0] || 'Over-Threshold Review',
        riskScore: intent.aiRiskScore || 35,
        decision: evaluation.decision,
        policyChecks: evaluation.checks,
        txHash,
        idempotencyKey,
        requestHash
      };

      serverStore.addTransaction(createdTransaction);

      // 2. Create approval item
      const monthlyBudget = agent?.monthlyBudget || 5000;
      createdApproval = {
        id: `appr_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        transactionId: txId,
        agentId: intent.agentId,
        agentName: agent?.name || intent.agentId,
        agentRole: agent?.role || 'Procurement Agent',
        vendor: intent.vendor,
        category: intent.category,
        amount: intent.amount,
        submittedAt: 'Just now',
        urgency: intent.amount > 1500 ? 'EXPEDITE' : 'STANDARD',
        triggerReason: evaluation.escalationReasons[0] || 'Exceeds autonomous limit',
        rationale: intent.rationale,
        riskScore: intent.aiRiskScore || 35,
        monthlyBudgetImpactPct: Math.round((intent.amount / monthlyBudget) * 100),
        policyViolations: evaluation.violations,
        escalationReasons: evaluation.escalationReasons,
        status: 'PENDING'
      };

      serverStore.addApproval(createdApproval);
      checkpointIdempotency(createdApproval);

      // 3. Record audit event
      serverStore.getAuditLedger().record({
        actorType: 'SYSTEM_GOVERNOR',
        actorName: 'PayPilot Policy Governor',
        action: 'Routed to Human Approval Queue',
        category: 'APPROVAL',
        severity: 'NOTICE',
        details: `Routed $${intent.amount.toFixed(2)} at ${intent.vendor} for human sign-off: ${evaluation.escalationReasons.join('; ')}`,
        metadata: {
          decision: evaluation.decision,
          txId,
          amount: intent.amount,
          vendor: intent.vendor,
          escalationReasons: evaluation.escalationReasons
        }
      });

    } else {
      // BLOCKED
      createdTransaction = {
        id: txId,
        referenceNumber: refNum,
        timestamp: nowStr,
        agentId: intent.agentId,
        agentName: agent?.name || intent.agentId,
        agentRole: agent?.role || 'Procurement Agent',
        vendor: intent.vendor,
        category: intent.category,
        amount: intent.amount,
        currency: intent.currency,
        status: 'BLOCKED',
        paymentState: 'DECLINED',
        paymentMethod: 'PAYPAL_SANDBOX_CARD',
        cardLast4: agent?.cardLast4 || '4491',
        rationale: intent.rationale,
        policyMatched: evaluation.violations[0] || 'Zero-Trust Policy Violation',
        riskScore: Math.max(75, intent.aiRiskScore || 80),
        decision: evaluation.decision,
        policyChecks: evaluation.checks,
        rejectedReason: evaluation.violations.join('; '),
        txHash,
        idempotencyKey,
        requestHash
      };

      serverStore.addTransaction(createdTransaction);
      checkpointIdempotency(null);

      serverStore.getAuditLedger().record({
        actorType: 'SECURITY_RULE',
        actorName: 'PayPilot Zero-Trust Guardrail',
        action: 'Autonomous Purchase Blocked',
        category: 'SECURITY_TRIGGER',
        severity: 'WARNING',
        details: `Blocked $${intent.amount.toFixed(2)} at ${intent.vendor} by ${agent?.name || intent.agentId}. Violation: ${evaluation.violations.join('; ')}`,
        metadata: {
          decision: evaluation.decision,
          txId,
          amount: intent.amount,
          vendor: intent.vendor,
          violations: evaluation.violations
        }
      });
    }

    const payloadResponse = {
      success: true,
      requestId: intent.requestId,
      decision: evaluation.decision,
      passed: evaluation.passed,
      intent: {
        agentId: intent.agentId,
        vendor: intent.vendor,
        amount: intent.amount,
        currency: intent.currency,
        category: intent.category,
        rationale: intent.rationale,
        aiAdvisoryRisk: intent.aiRiskScore,
        aiRationaleSummary: intent.aiRationaleSummary
      },
      evaluation: {
        decision: evaluation.decision,
        checks: evaluation.checks,
        violations: evaluation.violations,
        escalationReasons: evaluation.escalationReasons,
        securityHash: evaluation.securityHash,
        evaluatedAt: evaluation.evaluatedAt
      },
      settlement: settlementResult,
      transaction: createdTransaction,
      approvalRequest: createdApproval
    };

    if (activeIdempotencyKey) {
      serverStore.completeIdempotentRequest(activeIdempotencyKey, payloadResponse);
    }

    return res.json(payloadResponse);

  } catch (error: any) {
    if (activeIdempotencyKey) {
      serverStore.failIdempotentRequest(activeIdempotencyKey);
    }
    console.error('Critical failure in /api/purchases/request:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Internal spend-governance failure',
      decision: 'BLOCKED'
    });
  }
});

// -----------------------------------------------------------------
// Backward-Compatible Adapter for Frontend Simulate Modal
// (Delegates directly to the deterministic policy engine pipeline)
// -----------------------------------------------------------------
app.post('/api/ai/evaluate-purchase', async (req: Request, res: Response) => {
  try {
    const {
      agentId,
      agentName,
      agentRole,
      vendor,
      amount,
      category,
      rationale,
      idempotencyKey
    } = req.body;

    const targetAgentId = agentId || serverStore.getAllAgents().find(a => a.name === agentName)?.id || 'agent_devops_01';

    // Call full deterministic pipeline
    const intent = await aiAgentAdvisor.analyzeAndFormIntent({
      agentId: targetAgentId,
      agentName,
      agentRole,
      vendor: vendor || 'Unknown Vendor',
      amount: Number(amount) || 0,
      category: category || 'Software & SaaS',
      rationale: rationale || 'Operational purchase',
      idempotencyKey
    });

    const evaluation = policyEngine.evaluate(intent);

    return res.json({
      success: true,
      source: 'paypilot-deterministic-v2',
      data: {
        verdict: evaluation.decision,
        riskScore: intent.aiRiskScore || 15,
        confidenceScore: intent.aiConfidenceScore || 95,
        reasoning: evaluation.decision === 'APPROVED_AUTONOMOUSLY'
          ? `Autonomous policy validated: purchase of $${intent.amount.toFixed(2)} at ${intent.vendor} conforms to all 10 deterministic security rules.`
          : evaluation.decision === 'REQUIRES_HUMAN_APPROVAL'
          ? `Review mandated: ${evaluation.escalationReasons.join('; ')}`
          : `Blocked: ${evaluation.violations.join('; ')}`,
        policyChecks: evaluation.checks.map(c => ({
          name: c.name,
          passed: c.status === 'PASSED',
          details: c.details
        })),
        suggestedAction: evaluation.decision === 'APPROVED_AUTONOMOUSLY'
          ? 'Eligible for autonomous settlement'
          : evaluation.decision === 'REQUIRES_HUMAN_APPROVAL'
          ? 'Route to human controller queue'
          : 'Enforce zero-trust transaction block',
        violations: evaluation.violations,
        escalationReasons: evaluation.escalationReasons,
        securityHash: evaluation.securityHash
      }
    });
  } catch (error: any) {
    console.error('Error in /api/ai/evaluate-purchase:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Policy evaluation error',
      data: {
        verdict: 'BLOCKED',
        riskScore: 99,
        confidenceScore: 100,
        reasoning: 'Evaluation failed closed due to an internal security exception.'
      }
    });
  }
});

// -----------------------------------------------------------------
// Spending Policies (with Role-Based Access Control)
// -----------------------------------------------------------------
app.get('/api/policies', (req: Request, res: Response) => {
  res.json({
    success: true,
    policies: serverStore.getAllPolicies()
  });
});

app.post('/api/policies', (req: Request, res: Response) => {
  const user = getAuthUser(req);
  if (!denyUnless(
    req,
    res,
    authService.canEditPolicy.bind(authService),
    'create a spending policy',
    '403 Forbidden: Insufficient permissions to modify policies'
  )) return;

  const { name, category, maxPerTransaction, monthlyBudgetLimit, autonomousThreshold, whitelistedVendors, blacklistedVendors, enforcementLevel, description } = req.body;
  const newPolicy: ServerPolicy = {
    id: `pol_${Date.now()}`,
    name: name || 'Custom Policy',
    category: category || 'Software & SaaS',
    status: 'ACTIVE',
    maxPerTransaction: Number(maxPerTransaction) || 500,
    monthlyBudgetLimit: Number(monthlyBudgetLimit) || 5000,
    autonomousThreshold: Number(autonomousThreshold) || 150,
    approvalType: req.body.approvalType || 'AUTO_UNDER_THRESHOLD',
    whitelistedVendors: Array.isArray(whitelistedVendors) ? whitelistedVendors : [],
    blacklistedVendors: Array.isArray(blacklistedVendors) ? blacklistedVendors : [],
    enforcementLevel: enforcementLevel || 'STRICT_BLOCK',
    description: description || 'Policy rule',
    lastUpdated: new Date().toISOString().substring(0, 10),
    createdBy: `${user.name} (${user.role})`
  };

  serverStore.addPolicy(newPolicy, `${user.name} (${user.role})`);
  res.json({ success: true, policy: newPolicy });
});

app.delete('/api/policies/:id', (req: Request, res: Response) => {
  const user = getAuthUser(req);
  if (!denyUnless(
    req,
    res,
    authService.canEditPolicy.bind(authService),
    'delete a spending policy',
    '403 Forbidden: Insufficient permissions to delete policies'
  )) return;

  const deleted = serverStore.deletePolicy(req.params.id, `${user.name} (${user.role})`);
  if (!deleted) {
    return res.status(404).json({ error: 'Policy not found' });
  }
  res.json({ success: true, deletedId: req.params.id });
});

app.post('/api/policies/:id/toggle', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canEditPolicy.bind(authService),
    'toggle a spending policy',
    '403 Forbidden: Insufficient permissions to modify policies'
  )) return;

  const user = getAuthUser(req);
  const policy = serverStore.getPolicy(req.params.id);
  if (!policy) {
    return res.status(404).json({ success: false, error: 'POLICY_NOT_FOUND' });
  }

  const nextStatus = policy.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
  const updated = serverStore.setPolicyStatus(policy.id, nextStatus, `${user.name} (${user.role})`);
  res.json({ success: true, policy: updated });
});

// -----------------------------------------------------------------
// AI Policy Generator (Natural Language to JSON Schema)
// -----------------------------------------------------------------
app.post('/api/ai/generate-policy', async (req: Request, res: Response) => {
  try {
    if (!denyUnless(
      req,
      res,
      authService.canEditPolicy.bind(authService),
      'generate spending policy drafts',
      '403 Forbidden: Insufficient permissions to generate policies'
    )) return;

    const { instruction } = req.body;
    if (!instruction || typeof instruction !== 'string') {
      return res.status(400).json({ error: 'Instruction text is required' });
    }

    if (process.env.GEMINI_API_KEY) {
      const { GoogleGenAI } = await import('@google/genai');
      const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `You are PayPilot's policy compiler. Translate this plain-language corporate spending directive into an actionable fintech spending policy:
"${instruction}"

Output JSON only in this schema:
{
  "name": "Short descriptive title (3-5 words)",
  "category": "Software & SaaS" | "Cloud Infrastructure" | "AI Compute & Models" | "Travel & Logistics" | "Office & Hardware" | "Freelancers & APIs",
  "maxPerTransaction": number,
  "monthlyBudgetLimit": number,
  "approvalRequirement": "ALWAYS_AUTO" | "OVER_THRESHOLD" | "ALWAYS_HUMAN" | "TWO_FACTOR_FINANCE",
  "autonomousThreshold": number,
  "whitelistedVendors": string[],
  "blacklistedVendors": string[],
  "enforcementLevel": "STRICT_BLOCK" | "WARN_AND_LOG" | "MANAGER_ESCALATION",
  "explanation": "Clear 1-sentence summary of the policy rule"
}`;

      try {
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('AI timeout')), 4000));
        const aiPromise = gemini.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.1
          }
        });

        const aiResponse: any = await Promise.race([aiPromise, timeoutPromise]);
        const responseText = aiResponse?.text;
        if (responseText) {
          const parsed = JSON.parse(responseText);
          return res.json({ success: true, policy: parsed, source: 'gemini-3.8-flash' });
        }
      } catch (geminiErr) {
        console.warn('Gemini policy compiler timed out or failed, using rule compiler:', geminiErr);
      }
    }

    return res.json({
      success: true,
      source: 'rule-compiler',
      policy: {
        name: instruction.slice(0, 32) || 'Custom Spend Guardrail',
        category: 'Software & SaaS',
        maxPerTransaction: 250,
        monthlyBudgetLimit: 2500,
        approvalRequirement: 'OVER_THRESHOLD',
        autonomousThreshold: 100,
        whitelistedVendors: ['GitHub', 'AWS', 'OpenAI', 'Figma', 'Stripe'],
        blacklistedVendors: ['CryptoExchanges', 'Gambling', 'UnverifiedMarketplaces'],
        enforcementLevel: 'STRICT_BLOCK',
        explanation: `Compiled from guideline: "${instruction}"`
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Policy compilation failed' });
  }
});

// -----------------------------------------------------------------
// Agents Management
// -----------------------------------------------------------------
app.get('/api/agents', (req: Request, res: Response) => {
  res.json({
    success: true,
    agents: serverStore.getAllAgents()
  });
});

app.post('/api/agents', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canManageAgents.bind(authService),
    'provision an AI agent',
    '403 Forbidden: Insufficient permissions to provision agents'
  )) return;

  const user = getAuthUser(req);
  const body = req.body || {};
  const agent: ServerAgent = {
    id: `agent_${Date.now()}`,
    name: String(body.name || 'New Procurement Agent').trim() || 'New Procurement Agent',
    role: String(body.role || 'Autonomous Purchasing').trim() || 'Autonomous Purchasing',
    avatarColor: String(body.avatarColor || '#0070BA'),
    status: 'ACTIVE',
    monthlyBudget: Math.max(0, Number(body.monthlyBudget) || 3000),
    monthlySpent: 0,
    autonomousLimit: Math.max(0, Number(body.autonomousLimit) || 150),
    assignedCategories: Array.isArray(body.assignedCategories) ? body.assignedCategories : ['Software & SaaS'],
    approvedVendors: Array.isArray(body.approvedVendors) ? body.approvedVendors : ['GitHub', 'AWS', 'OpenAI'],
    totalTransactionsCount: 0,
    cardLast4: String(Math.floor(1000 + Math.random() * 9000)),
    lastActive: 'Just created',
    confidenceScore: 98.0,
    model: 'gemini-2.5-flash',
    description: String(body.description || 'Configured with strict autonomous spending guardrails.')
  };

  serverStore.createAgent(agent, `${user.name} (${user.role})`);
  res.json({ success: true, agent });
});

app.post('/api/agents/:id/toggle', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canManageAgents.bind(authService),
    'change agent status',
    '403 Forbidden: Insufficient permissions to manage agents'
  )) return;

  const user = getAuthUser(req);
  const actor = `${user.name} (${user.role})`;
  const updated = serverStore.toggleAgentStatus(req.params.id, actor);
  if (!updated) {
    return res.status(404).json({ error: 'Agent not found' });
  }
  res.json({ success: true, agent: updated });
});

// -----------------------------------------------------------------
// Risk Settings & Emergency Kill Switch
// -----------------------------------------------------------------
app.get('/api/risk-settings', (req: Request, res: Response) => {
  res.json({
    success: true,
    riskSettings: serverStore.getRiskSettings()
  });
});

app.patch('/api/risk-settings', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canManageKillSwitch.bind(authService),
    'modify risk governance settings',
    '403 Forbidden: Insufficient permissions to modify risk settings'
  )) return;

  const user = getAuthUser(req);
  const body = req.body || {};
  const allowedKeys = [
    'velocityLimitPerHour',
    'require2FAOverAmount',
    'anomalyDetectionSensitivity',
    'autoFreezeOnBreach',
    'allowedCurrencies',
    'blockedVendorCategories',
    'globalBlacklistedVendors'
  ];
  const updates: Record<string, unknown> = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      updates[key] = body[key];
    }
  }

  const riskSettings = serverStore.updateRiskSettings(updates as any, `${user.name} (${user.role})`);
  res.json({ success: true, riskSettings });
});

// -----------------------------------------------------------------
// Persisted Organization Settings
// -----------------------------------------------------------------
app.get('/api/settings', (req: Request, res: Response) => {
  res.json({
    success: true,
    settings: serverStore.getOrganizationSettings()
  });
});

app.patch('/api/settings', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canEditPolicy.bind(authService),
    'modify organization settings',
    '403 Forbidden: Insufficient permissions to modify organization settings'
  )) return;

  const body = req.body || {};
  const updates: Record<string, string | number> = {};

  if (Object.prototype.hasOwnProperty.call(body, 'companyName')) {
    const value = boundedString(body.companyName, 80);
    if (!value) return res.status(400).json({ success: false, error: 'INVALID_COMPANY_NAME' });
    updates.companyName = value;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'baseCurrency')) {
    const value = boundedString(body.baseCurrency, 3)?.toUpperCase();
    if (!value || !['USD', 'EUR', 'GBP'].includes(value)) {
      return res.status(400).json({ success: false, error: 'INVALID_BASE_CURRENCY' });
    }
    updates.baseCurrency = value;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'aiModel')) {
    const value = boundedString(body.aiModel, 80);
    if (!value) return res.status(400).json({ success: false, error: 'INVALID_AI_MODEL' });
    updates.aiModel = value;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'aiConfidenceThreshold')) {
    const value = boundedNumber(body.aiConfidenceThreshold, 50, 100);
    if (value === null) {
      return res.status(400).json({ success: false, error: 'INVALID_CONFIDENCE_THRESHOLD' });
    }
    updates.aiConfidenceThreshold = Math.round(value);
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ success: false, error: 'NO_SETTINGS_PROVIDED' });
  }

  const user = getAuthUser(req);
  const settings = serverStore.updateOrganizationSettings(updates, `${user.name} (${user.role})`);
  res.json({ success: true, settings });
});

app.get('/api/kill-switch', (req: Request, res: Response) => {
  res.json({
    masterKillSwitch: serverStore.getRiskSettings().masterKillSwitch
  });
});

app.post('/api/kill-switch', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canManageKillSwitch.bind(authService),
    'toggle the emergency kill switch',
    '403 Forbidden: Only the CFO or Super Admin may toggle the kill switch'
  )) return;

  const user = getAuthUser(req);
  const { enabled } = req.body;
  const isEnabled = Boolean(enabled);
  serverStore.setKillSwitch(isEnabled, `${user.name} (${user.role})`);
  res.json({
    success: true,
    masterKillSwitch: isEnabled
  });
});

app.post('/api/demo/reset', (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canManageKillSwitch.bind(authService),
    'reset the demo environment',
    '403 Forbidden: Only the CFO or Super Admin may reset demo data'
  )) return;

  serverStore.seedBaseline();
  res.json({ success: true });
});

// -----------------------------------------------------------------
// Transactions Ledger
// -----------------------------------------------------------------
app.get('/api/transactions', (req: Request, res: Response) => {
  res.json({
    success: true,
    transactions: serverStore.getAllTransactions()
  });
});

app.post('/api/transactions/:id/refund', async (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canApprove.bind(authService),
    'refund a captured transaction',
    '403 Forbidden: Only an authorized finance approver may issue refunds'
  )) return;

  const reason = boundedString(req.body?.reason, 300) || 'Finance-initiated refund';
  const user = getAuthUser(req);
  try {
    const result = await paypalSettlementService.refundTransaction(
      req.params.id,
      `${user.name} (${user.role})`,
      reason
    );
    return res.json({ success: true, ...result });
  } catch (error: any) {
    if (error?.message === 'TRANSACTION_NOT_FOUND') {
      return res.status(404).json({ success: false, error: 'TRANSACTION_NOT_FOUND' });
    }
    if (String(error?.message || '').startsWith('TRANSACTION_NOT_REFUNDABLE')) {
      return res.status(409).json({
        success: false,
        error: 'TRANSACTION_NOT_REFUNDABLE',
        message: 'Only captured PayPal Sandbox payments can be refunded.'
      });
    }
    if (String(error?.message || '').startsWith('PAYPAL_UNCONFIGURED')) {
      return res.status(409).json({
        success: false,
        error: 'PAYPAL_UNCONFIGURED',
        message: 'PayPal credentials are required to submit a real sandbox refund. No refund was fabricated.'
      });
    }
    console.error('Refund failed:', error);
    return res.status(502).json({
      success: false,
      error: 'REFUND_FAILED',
      message: 'PayPal refund could not be completed. No local refund state was written.'
    });
  }
});

// -----------------------------------------------------------------
// Attack Simulation Lab (isolated ledger, real deterministic engine)
// -----------------------------------------------------------------
app.get('/api/attack-simulations', (req: Request, res: Response) => {
  res.json({
    success: true,
    scenarios: attackSimulationService.listScenarios(),
    simulationOnly: true,
    paymentsExecuted: false
  });
});

app.post('/api/attack-simulations/run', (req: Request, res: Response) => {
  const scenarioId = boundedString(req.body?.scenarioId, 64) as AttackScenarioId | null;
  if (!scenarioId) {
    return res.status(400).json({ success: false, error: 'INVALID_SCENARIO_ID' });
  }

  const user = getAuthUser(req);
  try {
    const result = attackSimulationService.run(
      scenarioId,
      `${user.name} (${user.role})`
    );
    return res.json({
      success: true,
      simulationOnly: true,
      paymentsExecuted: false,
      transactionCreated: false,
      result
    });
  } catch (error: any) {
    if (error?.message === 'UNKNOWN_SCENARIO') {
      return res.status(404).json({ success: false, error: 'UNKNOWN_SCENARIO' });
    }
    console.error('Attack simulation failed:', error);
    return res.status(500).json({
      success: false,
      error: 'SIMULATION_FAILED',
      message: 'The isolated simulation could not be completed.'
    });
  }
});

// -----------------------------------------------------------------
// Approvals Queue & PayPal Settlement Execution
// -----------------------------------------------------------------
app.get('/api/approvals', (req: Request, res: Response) => {
  res.json({
    success: true,
    approvals: serverStore.getAllApprovals()
  });
});

app.post('/api/approvals/:id/decision', async (req: Request, res: Response) => {
  if (!denyUnless(
    req,
    res,
    authService.canApprove.bind(authService),
    'resolve purchase approvals',
    '403 Forbidden: Only an authorized finance approver may resolve approvals'
  )) return;

  const user = getAuthUser(req);
  const actor = `${user.name} (${user.role})`;
  const { decision, notes = '' } = req.body;
  if (decision !== 'APPROVED' && decision !== 'REJECTED') {
    return res.status(400).json({ error: 'Decision must be APPROVED or REJECTED' });
  }

  const result = serverStore.resolveApproval(req.params.id, decision, notes, actor);
  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      return res.status(404).json({
        success: false,
        error: 'APPROVAL_NOT_FOUND',
        message: 'Approval request not found'
      });
    }

    return res.status(409).json({
      success: false,
      error: 'APPROVAL_ALREADY_RESOLVED',
      message: `This approval has already been ${result.approval?.status.toLowerCase()}.`,
      approval: result.approval
    });
  }

  let settlementResult: any = null;
  if (decision === 'APPROVED' && result.transaction) {
    try {
      settlementResult = await paypalSettlementService.processSettlement(
        result.transaction,
        actor
      );

      if (settlementResult?.settled && result.transaction.paymentState === 'CAPTURED') {
        result.transaction.status = 'COMPLETED';
      } else {
        result.transaction.status = 'APPROVED_NOT_SETTLED';
        if (settlementResult?.warning) {
          result.transaction.settlementWarning = settlementResult.warning;
        }
      }
    } catch (settlementErr: any) {
      const reason = settlementErr?.message || 'PayPal settlement failed';
      serverStore.markSettlementFailure(result.transaction.id, reason);
      settlementResult = {
        settled: false,
        paymentState: 'FAILED',
        warning: reason
      };
    }
  } else if (decision === 'REJECTED' && result.transaction) {
    result.transaction.paymentState = 'DECLINED';
  }

  res.json({ success: true, result, settlement: settlementResult });
});

// -----------------------------------------------------------------
// PayPal Sandbox Endpoints & Webhooks
// -----------------------------------------------------------------
app.get('/api/paypal/config', (req: Request, res: Response) => {
  const status = paypalClient.getConfigStatus();
  res.json({
    success: true,
    config: status
  });
});

app.post('/api/paypal/test-connection', async (req: Request, res: Response) => {
  try {
    if (!denyUnless(
      req,
      res,
      authService.canApprove.bind(authService),
      'test PayPal credentials',
      '403 Forbidden: Insufficient permissions to test PayPal'
    )) return;

    const testResult = await paypalClient.testConnection();
    res.json(testResult);
  } catch (error: any) {
    res.status(500).json({
      success: false,
      connected: false,
      message: error.message || 'Connection test failed',
      timestamp: new Date().toISOString()
    });
  }
});

app.post('/api/paypal/orders/:id/capture', async (req: Request, res: Response) => {
  try {
    if (!denyUnless(
      req,
      res,
      authService.canApprove.bind(authService),
      'capture a PayPal order',
      '403 Forbidden: Insufficient permissions to capture payments'
    )) return;

    const orderId = req.params.id;
    const tx = serverStore.getAllTransactions().find(item => item.paypalOrderId === orderId);
    if (!tx) {
      return res.status(404).json({
        success: false,
        error: 'ORDER_NOT_LINKED_TO_TRANSACTION',
        message: 'Only orders created by PayPilot for a known transaction may be captured.'
      });
    }
    if (tx.status === 'REFUNDED' || tx.paymentState === 'CAPTURED') {
      return res.status(409).json({
        success: false,
        error: 'ORDER_ALREADY_FINALIZED',
        message: 'This transaction is already captured or refunded.'
      });
    }

    const user = getAuthUser(req);
    const idempotencyKey = (req.headers['paypal-request-id'] as string) || `capture_${tx.id}`;
    const captureResult = await paypalClient.captureOrder(orderId, idempotencyKey);
    tx.paymentState = 'CAPTURED';
    tx.status = 'COMPLETED';
    tx.paypalCaptureId = captureResult.captureId;
    tx.paypalStatus = captureResult.status;
    tx.reconciledAt = captureResult.reconciledAt;
    tx.isRealPayPalSettlement = true;

    if (!tx.agentSpendApplied) {
      const agent = serverStore.getAgent(tx.agentId);
      if (agent) {
        agent.monthlySpent += tx.amount;
        agent.totalTransactionsCount += 1;
      }
      tx.agentSpendApplied = true;
    }

    serverStore.getAuditLedger().record({
      actorType: 'HUMAN_OPERATOR',
      actorName: `${user.name} (${user.role})`,
      action: 'Linked PayPal Order Captured',
      category: 'TRANSACTION',
      severity: 'INFO',
      details: `Captured PayPal Sandbox order ${orderId} for transaction ${tx.referenceNumber}.`,
      metadata: { transactionId: tx.id, paypalOrderId: orderId, captureId: captureResult.captureId }
    });

    return res.json({ success: true, capture: captureResult, transaction: tx });
  } catch (error: any) {
    console.error('Capture failed:', error);
    res.status(502).json({
      success: false,
      error: 'CAPTURE_FAILED',
      message: 'PayPal capture could not be completed. No local capture state was written.'
    });
  }
});

app.post('/api/webhooks/paypal', async (req: Request, res: Response) => {
  try {
    const authAlgo = (req.headers['paypal-auth-algo'] as string) || '';
    const certUrl = (req.headers['paypal-cert-url'] as string) || '';
    const transmissionId = (req.headers['paypal-transmission-id'] as string) || '';
    const transmissionSig = (req.headers['paypal-transmission-sig'] as string) || '';
    const transmissionTime = (req.headers['paypal-transmission-time'] as string) || '';

    // Verify cryptographic signature via PayPal REST API with SSRF cert check
    const verification = await paypalClient.verifyWebhookSignature({
      authAlgo,
      certUrl,
      transmissionId,
      transmissionSig,
      transmissionTime,
      webhookEvent: req.body
    });

    if (!verification.isValid) {
      serverStore.getAuditLedger().record({
        actorType: 'SECURITY_RULE',
        actorName: 'PayPal Webhook Guardrail',
        action: 'Invalid Webhook Signature Blocked',
        category: 'SECURITY_TRIGGER',
        severity: 'WARNING',
        details: `Rejected unverified PayPal webhook event. Reason: ${verification.reason || 'Signature mismatch'}`
      });
      return res.status(400).json({
        error: 'Invalid PayPal webhook signature',
        reason: verification.reason
      });
    }

    // Signature verified. Event IDs are persisted for 30 days so retries and
    // duplicate deliveries cannot apply a second state transition.
    const eventId = String(req.body?.id || transmissionId || '');
    if (!eventId || !serverStore.claimWebhookEvent(eventId)) {
      return res.json({
        success: true,
        duplicate: true,
        reconciliation: {
          reconciled: false,
          actionTaken: 'Duplicate webhook ignored (event already processed)'
        }
      });
    }

    try {
      const reconciliation = await paypalSettlementService.reconcileWebhookEvent(req.body);
      return res.json({
        success: true,
        reconciliation
      });
    } catch (reconcileError) {
      serverStore.releaseWebhookEvent(eventId);
      throw reconcileError;
    }

  } catch (error: any) {
    console.error('Error handling PayPal webhook:', error);
    res.status(500).json({
      success: false,
      error: 'WEBHOOK_PROCESSING_FAILED',
      message: 'The verified webhook could not be reconciled safely.'
    });
  }
});

// -----------------------------------------------------------------
// Immutable-Style Audit Logs & Chain Verification
// -----------------------------------------------------------------
app.get('/api/audit-logs', (req: Request, res: Response) => {
  res.json({
    success: true,
    logs: serverStore.getAuditLedger().getLogs()
  });
});

app.get('/api/audit-logs/verify', (req: Request, res: Response) => {
  const verification = serverStore.getAuditLedger().verifyIntegrity();
  res.json({
    success: true,
    verification
  });
});

app.use('/api', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API_ROUTE_NOT_FOUND',
    message: 'The requested API route does not exist.'
  });
});

app.use((error: any, req: Request, res: Response, next: (err?: any) => void) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error?.type === 'entity.too.large') {
    res.status(413).json({ success: false, error: 'PAYLOAD_TOO_LARGE' });
    return;
  }
  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({ success: false, error: 'INVALID_JSON' });
    return;
  }

  console.error('Unhandled request failure:', error);
  const body = safeErrorBody(error);
  res.status(500).json({ success: false, ...body });
});

// -----------------------------------------------------------------
// Start Express Server & Mount Vite in Dev
// -----------------------------------------------------------------
async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  } else if (process.env.PAYPILOT_DISABLE_VITE !== '1') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  const httpServer = app.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`PayPilot full-stack server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => {
      serverStore.close();
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer();
