import crypto from 'crypto';
import { 
  DecisionState, 
  PolicyCheckResult, 
  PolicyEvaluationResult, 
  PurchaseIntent, 
  ServerAgent, 
  ServerPolicy, 
  ServerRiskSettings 
} from './types';
import { ServerStore } from './store';

export class DeterministicPolicyEngine {
  private store: ServerStore;

  constructor(store: ServerStore) {
    this.store = store;
  }

  /**
   * Deterministically evaluates a purchase intent against corporate spending rules.
   * Gemini AI has ZERO authority here - evaluation is strictly mathematical and state-bound.
   * Fails closed on any invariant violation.
   */
  public evaluate(intent: PurchaseIntent): PolicyEvaluationResult {
    const evaluatedAt = new Date().toISOString();
    const checks: PolicyCheckResult[] = [];
    const violations: string[] = [];
    const escalationReasons: string[] = [];
    let decision: DecisionState = 'APPROVED_AUTONOMOUSLY';

    try {
      const riskSettings = this.store.getRiskSettings();

      // -------------------------------------------------------------
      // 1. Currency & Amount Validation
      // -------------------------------------------------------------
      const amount = Number(intent.amount);
      const currency = (intent.currency || '').toUpperCase().trim();
      const isValidAmount = typeof amount === 'number' && !isNaN(amount) && isFinite(amount) && amount > 0 && amount <= 100000;
      const isValidCurrency = riskSettings.allowedCurrencies.includes(currency);

      if (!isValidAmount || !isValidCurrency) {
        checks.push({
          checkId: 'RULE_01_AMOUNT_CURRENCY',
          name: 'Currency & Amount Validation',
          status: 'FAILED',
          details: !isValidAmount 
            ? `Invalid amount: $${intent.amount}. Must be positive finite number <= $100,000.`
            : `Unsupported currency: "${intent.currency}". Allowed: [${riskSettings.allowedCurrencies.join(', ')}].`,
          deterministicRule: 'amount > 0 && amount <= 100000 && currency in allowedCurrencies'
        });
        violations.push(checks[checks.length - 1].details);
        decision = 'BLOCKED';
      } else {
        checks.push({
          checkId: 'RULE_01_AMOUNT_CURRENCY',
          name: 'Currency & Amount Validation',
          status: 'PASSED',
          details: `Valid amount of ${currency} ${amount.toFixed(2)}.`,
          deterministicRule: 'amount > 0 && amount <= 100000 && currency in allowedCurrencies'
        });
      }

      // -------------------------------------------------------------
      // 2. Emergency Kill Switch
      // -------------------------------------------------------------
      if (riskSettings.masterKillSwitch) {
        checks.push({
          checkId: 'RULE_02_KILL_SWITCH',
          name: 'Emergency Kill Switch Guardrail',
          status: 'FAILED',
          details: 'Master financial kill switch is engaged across all autonomous AI purchasing.',
          deterministicRule: 'riskSettings.masterKillSwitch === false'
        });
        violations.push('Emergency kill switch is actively freezing all AI agent transactions.');
        decision = 'BLOCKED';
      } else {
        checks.push({
          checkId: 'RULE_02_KILL_SWITCH',
          name: 'Emergency Kill Switch Guardrail',
          status: 'PASSED',
          details: 'Master kill switch is disengaged. Autonomous rails active.',
          deterministicRule: 'riskSettings.masterKillSwitch === false'
        });
      }

      // -------------------------------------------------------------
      // 3. Agent Active Status
      // -------------------------------------------------------------
      const agent: ServerAgent | undefined = this.store.getAgent(intent.agentId);
      if (!agent) {
        checks.push({
          checkId: 'RULE_03_AGENT_STATUS',
          name: 'Agent Provisioning & Identity Verification',
          status: 'FAILED',
          details: `Agent ID "${intent.agentId}" does not exist in authorized fleet registry.`,
          deterministicRule: 'agent != null && agent.status === ACTIVE'
        });
        violations.push(`Unregistered agent identifier "${intent.agentId}".`);
        decision = 'BLOCKED';
      } else if (agent.status !== 'ACTIVE') {
        checks.push({
          checkId: 'RULE_03_AGENT_STATUS',
          name: 'Agent Operational Status',
          status: 'FAILED',
          details: `Agent "${agent.name}" is in ${agent.status} state. Purchases prohibited while not ACTIVE.`,
          deterministicRule: 'agent.status === ACTIVE'
        });
        violations.push(`Agent is currently ${agent.status.toLowerCase()}.`);
        decision = 'BLOCKED';
      } else {
        checks.push({
          checkId: 'RULE_03_AGENT_STATUS',
          name: 'Agent Operational Status',
          status: 'PASSED',
          details: `Agent "${agent.name}" is verified ACTIVE with tokenized virtual card •••• ${agent.cardLast4}.`,
          deterministicRule: 'agent.status === ACTIVE'
        });
      }

      // -------------------------------------------------------------
      // 4. Allowed Spending Categories
      // -------------------------------------------------------------
      if (agent) {
        const categoryMatch = agent.assignedCategories.some(
          c => c.toLowerCase() === intent.category.toLowerCase()
        );

        if (!categoryMatch) {
          checks.push({
            checkId: 'RULE_04_CATEGORY_AUTH',
            name: 'Agent Category Authorization',
            status: 'FAILED',
            details: `Category "${intent.category}" is outside agent mandate. Allowed categories: [${agent.assignedCategories.join(', ')}].`,
            deterministicRule: 'category in agent.assignedCategories'
          });
          violations.push(`Category "${intent.category}" not authorized for ${agent.name}.`);
          decision = 'BLOCKED';
        } else {
          checks.push({
            checkId: 'RULE_04_CATEGORY_AUTH',
            name: 'Agent Category Authorization',
            status: 'PASSED',
            details: `Category "${intent.category}" is permitted under agent mandate.`,
            deterministicRule: 'category in agent.assignedCategories'
          });
        }
      }

      // -------------------------------------------------------------
      // 5. Merchant Blacklist Validation
      // -------------------------------------------------------------
      const vendorName = (intent.vendor || '').trim();
      const policyForCat: ServerPolicy | undefined = this.store.getPolicyForCategory(intent.category);

      const isGloballyBlacklisted = riskSettings.globalBlacklistedVendors.some(
        bad => vendorName.toLowerCase().includes(bad.toLowerCase())
      );
      const isPolicyBlacklisted = policyForCat?.blacklistedVendors.some(
        bad => vendorName.toLowerCase().includes(bad.toLowerCase())
      );

      if (isGloballyBlacklisted || isPolicyBlacklisted) {
        checks.push({
          checkId: 'RULE_05_MERCHANT_BLACKLIST',
          name: 'Merchant Blacklist Screening',
          status: 'FAILED',
          details: `Vendor "${vendorName}" matches blacklisted/high-risk merchant pattern.`,
          deterministicRule: 'vendor not in globalBlacklist && vendor not in policyBlacklist'
        });
        violations.push(`Merchant "${vendorName}" is prohibited under zero-trust blacklist.`);
        decision = 'BLOCKED';
      } else {
        checks.push({
          checkId: 'RULE_05_MERCHANT_BLACKLIST',
          name: 'Merchant Blacklist Screening',
          status: 'PASSED',
          details: `Vendor "${vendorName}" cleared blacklist screening.`,
          deterministicRule: 'vendor not in globalBlacklist && vendor not in policyBlacklist'
        });
      }

      // -------------------------------------------------------------
      // 6. Merchant Whitelist Validation
      // -------------------------------------------------------------
      if (agent) {
        const agentWhitelist = agent.approvedVendors || [];
        const policyWhitelist = policyForCat?.whitelistedVendors || [];
        const hasAgentWhitelist = agentWhitelist.length > 0;
        const hasPolicyWhitelist = policyWhitelist.length > 0;

        const isAgentWhitelisted = !hasAgentWhitelist || agentWhitelist.some(
          w => vendorName.toLowerCase().includes(w.toLowerCase())
        );
        const isPolicyWhitelisted = !hasPolicyWhitelist || policyWhitelist.some(
          w => vendorName.toLowerCase().includes(w.toLowerCase())
        );

        if (!isAgentWhitelisted || !isPolicyWhitelisted) {
          if (policyForCat?.enforcementLevel === 'STRICT_BLOCK') {
            checks.push({
              checkId: 'RULE_06_MERCHANT_WHITELIST',
              name: 'Merchant Whitelist Enforcement',
              status: 'FAILED',
              details: `Vendor "${vendorName}" is not on required strict whitelist for ${intent.category}.`,
              deterministicRule: 'vendor in whitelist'
            });
            violations.push(`Vendor "${vendorName}" not on strict whitelist.`);
            decision = 'BLOCKED';
          } else {
            checks.push({
              checkId: 'RULE_06_MERCHANT_WHITELIST',
              name: 'Merchant Whitelist Enforcement',
              status: 'ESCALATED',
              details: `Vendor "${vendorName}" is unverified / not on pre-approved whitelist. Escalated for review.`,
              deterministicRule: 'vendor in whitelist or requires human review'
            });
            escalationReasons.push(`Unverified vendor "${vendorName}" requires human review.`);
            if (decision !== 'BLOCKED') {
              decision = 'REQUIRES_HUMAN_APPROVAL';
            }
          }
        } else {
          checks.push({
            checkId: 'RULE_06_MERCHANT_WHITELIST',
            name: 'Merchant Whitelist Enforcement',
            status: 'PASSED',
            details: `Vendor "${vendorName}" matches pre-approved supplier whitelist.`,
            deterministicRule: 'vendor in whitelist'
          });
        }
      }

      // -------------------------------------------------------------
      // 7. Transaction Velocity Limits (Sliding 1-Hour Window)
      // -------------------------------------------------------------
      if (agent) {
        const hourlyVelocity = this.store.getRecentVelocityCount(agent.id, 3600000);
        const velocityLimit = riskSettings.velocityLimitPerHour;

        if (hourlyVelocity >= velocityLimit) {
          checks.push({
            checkId: 'RULE_07_VELOCITY_LIMIT',
            name: 'Hourly Velocity Limiter',
            status: 'FAILED',
            details: `Velocity limit exceeded: ${hourlyVelocity} transactions executed in the past hour (cap: ${velocityLimit}/hr).`,
            deterministicRule: 'recentTransactionsCount < riskSettings.velocityLimitPerHour'
          });
          violations.push(`Hourly transaction velocity breached (${hourlyVelocity}/${velocityLimit}).`);
          decision = 'BLOCKED';
        } else {
          checks.push({
            checkId: 'RULE_07_VELOCITY_LIMIT',
            name: 'Hourly Velocity Limiter',
            status: 'PASSED',
            details: `Velocity nominal: ${hourlyVelocity} / ${velocityLimit} transactions in trailing hour.`,
            deterministicRule: 'recentTransactionsCount < riskSettings.velocityLimitPerHour'
          });
        }
      }

      // -------------------------------------------------------------
      // 8. Duplicate Transaction Detection (Sliding 10-Minute Window)
      // -------------------------------------------------------------
      const fingerprint = crypto.createHash('sha256')
        .update(`${intent.agentId}|${vendorName.toLowerCase()}|${amount.toFixed(2)}|${intent.category.toLowerCase()}`)
        .digest('hex');

      const isDuplicate = this.store.isDuplicateFingerprint(fingerprint, 600000); // 10 mins
      if (isDuplicate) {
        checks.push({
          checkId: 'RULE_08_DUPLICATE_DETECTION',
          name: 'Idempotency & Replay Defense',
          status: 'FAILED',
          details: `Duplicate transaction detected: an identical charge of $${amount.toFixed(2)} at ${vendorName} was submitted within the duplicate window.`,
          deterministicRule: 'isDuplicateFingerprint === false'
        });
        violations.push(`Duplicate transaction replay rejected.`);
        decision = 'BLOCKED';
      } else {
        checks.push({
          checkId: 'RULE_08_DUPLICATE_DETECTION',
          name: 'Idempotency & Replay Defense',
          status: 'PASSED',
          details: 'Zero matching invoice hash or duplicate charge within trailing 10 minutes.',
          deterministicRule: 'isDuplicateFingerprint === false'
        });
      }

      // -------------------------------------------------------------
      // 9. Monthly Spending Budget
      // -------------------------------------------------------------
      if (agent) {
        const remainingBudget = agent.monthlyBudget - agent.monthlySpent;
        if (amount > remainingBudget) {
          checks.push({
            checkId: 'RULE_09_MONTHLY_BUDGET',
            name: 'Monthly Budget Boundary',
            status: 'FAILED',
            details: `Budget overrun: Requested $${amount.toFixed(2)} exceeds remaining monthly budget of $${remainingBudget.toFixed(2)} (Spent: $${agent.monthlySpent.toFixed(2)} / Cap: $${agent.monthlyBudget.toFixed(2)}).`,
            deterministicRule: 'amount <= (agent.monthlyBudget - agent.monthlySpent)'
          });
          violations.push(`Requested spend exceeds agent monthly budget ceiling.`);
          decision = 'BLOCKED';
        } else {
          checks.push({
            checkId: 'RULE_09_MONTHLY_BUDGET',
            name: 'Monthly Budget Boundary',
            status: 'PASSED',
            details: `Within monthly budget allocation. Remaining after purchase: $${(remainingBudget - amount).toFixed(2)}.`,
            deterministicRule: 'amount <= (agent.monthlyBudget - agent.monthlySpent)'
          });
        }
      }

      // -------------------------------------------------------------
      // 10. Single Transaction Spending Limit & Autonomous Ceiling
      // -------------------------------------------------------------
      if (agent) {
        const agentAutonomousCap = agent.autonomousLimit;
        const policyAutoCap = policyForCat ? policyForCat.autonomousThreshold : agentAutonomousCap;
        const effectiveAutoCap = Math.min(agentAutonomousCap, policyAutoCap);
        const policyMaxPerTx = policyForCat ? policyForCat.maxPerTransaction : 5000;
        const requiresMultiSig = amount >= riskSettings.require2FAOverAmount || policyForCat?.approvalType === 'MULTI_SIG_EXECUTIVE';

        if (amount > policyMaxPerTx) {
          if (policyForCat?.enforcementLevel === 'STRICT_BLOCK') {
            checks.push({
              checkId: 'RULE_10_TRANSACTION_LIMIT',
              name: 'Single Transaction Spending Limit',
              status: 'FAILED',
              details: `Amount $${amount.toFixed(2)} exceeds policy single-transaction ceiling of $${policyMaxPerTx.toFixed(2)}.`,
              deterministicRule: 'amount <= policy.maxPerTransaction'
            });
            violations.push(`Exceeds hard maximum transaction cap of $${policyMaxPerTx.toFixed(2)}.`);
            decision = 'BLOCKED';
          } else {
            checks.push({
              checkId: 'RULE_10_TRANSACTION_LIMIT',
              name: 'Single Transaction Spending Limit',
              status: 'ESCALATED',
              details: `Amount $${amount.toFixed(2)} exceeds policy ceiling ($${policyMaxPerTx.toFixed(2)}). Requires executive sign-off.`,
              deterministicRule: 'amount <= policy.maxPerTransaction or requires human review'
            });
            escalationReasons.push(`Exceeds single transaction cap ($${policyMaxPerTx.toFixed(2)}).`);
            if (decision !== 'BLOCKED') {
              decision = 'REQUIRES_HUMAN_APPROVAL';
            }
          }
        } else if (amount > effectiveAutoCap || requiresMultiSig || policyForCat?.approvalType === 'ALWAYS_REQUIRE_HUMAN') {
          const reasonMsg = requiresMultiSig
            ? `Amount $${amount.toFixed(2)} reaches high-value threshold ($${riskSettings.require2FAOverAmount.toFixed(2)}), mandating two-officer authorization.`
            : policyForCat?.approvalType === 'ALWAYS_REQUIRE_HUMAN'
            ? `Policy for ${intent.category} mandates 100% human-in-the-loop sign-off.`
            : `Amount $${amount.toFixed(2)} exceeds autonomous threshold ($${effectiveAutoCap.toFixed(2)}). Escalated for human review.`;

          checks.push({
            checkId: 'RULE_10_TRANSACTION_LIMIT',
            name: 'Autonomous Single-Transaction Ceiling',
            status: 'ESCALATED',
            details: reasonMsg,
            deterministicRule: 'amount <= effectiveAutonomousCap && !requiresMultiSig'
          });
          escalationReasons.push(reasonMsg);
          if (decision !== 'BLOCKED') {
            decision = 'REQUIRES_HUMAN_APPROVAL';
          }
        } else {
          checks.push({
            checkId: 'RULE_10_TRANSACTION_LIMIT',
            name: 'Autonomous Single-Transaction Ceiling',
            status: 'PASSED',
            details: `Amount $${amount.toFixed(2)} is within autonomous ceiling of $${effectiveAutoCap.toFixed(2)}.`,
            deterministicRule: 'amount <= effectiveAutonomousCap'
          });
        }
      }

    } catch (criticalErr: any) {
      // Fail closed on any runtime invariant exception
      decision = 'BLOCKED';
      violations.push(`Deterministic security engine runtime failure: ${criticalErr?.message || 'Unknown error'}`);
      checks.push({
        checkId: 'CRITICAL_SECURITY_FAIL_CLOSED',
        name: 'Deterministic Fail-Closed Invariant',
        status: 'FAILED',
        details: 'Unexpected execution exception caught. Transaction closed automatically.',
        deterministicRule: 'runtime_invariants_hold'
      });
    }

    // Generate cryptographic security signature of evaluation decision
    const securityPayload = `${evaluatedAt}|${intent.requestId}|${decision}|${checks.map(c => `${c.checkId}:${c.status}`).join(',')}`;
    const securityHash = crypto.createHash('sha256').update(securityPayload).digest('hex');

    return {
      decision,
      passed: decision === 'APPROVED_AUTONOMOUSLY',
      evaluatedAt,
      checks,
      violations,
      escalationReasons,
      engineVersion: '2.0.0-deterministic',
      securityHash
    };
  }
}
