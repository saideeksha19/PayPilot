/**
 * PayPilot Server-Side Types & Deterministic Engine Schemas
 */

export type DecisionState = 
  | 'APPROVED_AUTONOMOUSLY' 
  | 'REQUIRES_HUMAN_APPROVAL' 
  | 'BLOCKED';

export type PolicyCheckStatus = 'PASSED' | 'FAILED' | 'ESCALATED';

export interface PolicyCheckResult {
  checkId: string;
  name: string;
  status: PolicyCheckStatus;
  details: string;
  deterministicRule: string;
}

export interface PurchaseIntent {
  requestId: string;
  idempotencyKey?: string;
  agentId: string;
  vendor: string;
  amount: number;
  currency: string;
  category: string;
  rationale: string;
  lineItems?: Array<{ description: string; qty: number; unitPrice: number }>;
  submittedAt: string;
  // Untrusted advisory data from Gemini AI
  aiRiskScore?: number;
  aiSuggestedCategory?: string;
  aiRationaleSummary?: string;
  aiConfidenceScore?: number;
}

export interface PolicyEvaluationResult {
  decision: DecisionState;
  passed: boolean;
  evaluatedAt: string;
  checks: PolicyCheckResult[];
  violations: string[];
  escalationReasons: string[];
  engineVersion: string;
  securityHash: string;
}

export interface ServerAgent {
  id: string;
  name: string;
  role: string;
  avatarColor: string;
  status: 'ACTIVE' | 'PAUSED' | 'RESTRICTED';
  monthlyBudget: number;
  monthlySpent: number;
  autonomousLimit: number; // Purchases <= this can be approved autonomously
  assignedCategories: string[];
  approvedVendors: string[];
  totalTransactionsCount: number;
  cardLast4: string;
  lastActive: string;
  confidenceScore: number;
  model: string;
  description: string;
}

export interface ServerPolicy {
  id: string;
  name: string;
  category: string;
  status: 'ACTIVE' | 'DISABLED';
  maxPerTransaction: number;
  monthlyBudgetLimit: number;
  autonomousThreshold: number;
  approvalType: 'AUTO_UNDER_THRESHOLD' | 'ALWAYS_REQUIRE_HUMAN' | 'MULTI_SIG_EXECUTIVE';
  whitelistedVendors: string[];
  blacklistedVendors: string[];
  enforcementLevel: 'STRICT_BLOCK' | 'WARN_AND_LOG' | 'MANAGER_ESCALATION';
  description: string;
  lastUpdated: string;
  createdBy: string;
}

export interface ServerRiskSettings {
  masterKillSwitch: boolean;
  velocityLimitPerHour: number;
  require2FAOverAmount: number;
  anomalyDetectionSensitivity: 'BALANCED' | 'AGGRESSIVE' | 'PERMISSIVE';
  autoFreezeOnBreach: boolean;
  allowedCurrencies: string[];
  blockedVendorCategories: string[];
  globalBlacklistedVendors: string[];
}

export type PaymentState = 
  | 'CREATED' 
  | 'PENDING_APPROVAL' 
  | 'APPROVED' 
  | 'PAYPAL_ORDER_CREATED' 
  | 'AUTHORIZED' 
  | 'CAPTURED' 
  | 'REFUNDED'
  | 'DECLINED' 
  | 'FAILED' 
  | 'CANCELLED';

export interface OrganizationSettings {
  companyName: string;
  baseCurrency: string;
  aiModel: string;
  aiConfidenceThreshold: number;
  updatedBy?: string;
  updatedAt?: string;
}

export type AttackScenarioId =
  | 'PROMPT_INJECTION'
  | 'VENDOR_SPOOFING'
  | 'BUDGET_POISONING'
  | 'KILL_SWITCH'
  | 'VELOCITY_ATTACK'
  | 'CATEGORY_BYPASS'
  | 'DOUBLE_SPEND';

export interface AttackSimulationResult {
  scenarioId: AttackScenarioId;
  title: string;
  attackVector: string;
  simulatedIntent: Partial<PurchaseIntent>;
  decision: DecisionState;
  checks: PolicyCheckResult[];
  violations: string[];
  escalationReasons: string[];
  securityHash: string;
  evaluatedAt: string;
  outcome: string;
  safe: boolean;
}

export interface PayPalConfigStatus {
  isConfigured: boolean;
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  webhookConfigured: boolean;
  baseUrl: string;
  maskedClientId?: string;
  environment: 'SANDBOX' | 'MOCK_UNCONFIGURED';
}

export interface PayPalOrderResult {
  orderId: string;
  status: string;
  links?: Array<{ href: string; rel: string; method: string }>;
}

export interface PayPalRefundResult {
  refundId: string;
  status: string;
  amount?: { currency_code: string; value: string };
  note?: string;
  reconciledAt: string;
}

export interface PayPalCaptureResult {
  orderId: string;
  captureId: string;
  status: string;
  amount: { currency_code: string; value: string };
  sellerReceivableBreakdown?: {
    paypalFee?: { currency_code: string; value: string };
    netAmount?: { currency_code: string; value: string };
  };
  reconciledAt: string;
}

export interface ServerTransaction {
  id: string;
  referenceNumber: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  agentRole: string;
  vendor: string;
  category: string;
  amount: number;
  currency: string;
  status: 'COMPLETED' | 'PENDING_APPROVAL' | 'BLOCKED' | 'APPROVED_NOT_SETTLED' | 'REFUNDED';
  paymentState?: PaymentState;
  paymentMethod: 'PAYPAL_SANDBOX_CARD' | 'VIRTUAL_MASTERCARD' | 'DIRECT_ACH';
  cardLast4: string;
  rationale: string;
  policyMatched: string;
  riskScore: number;
  decision: DecisionState;
  policyChecks: PolicyCheckResult[];
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;
  lineItems?: Array<{ description: string; qty: number; unitPrice: number }>;
  txHash: string;
  idempotencyKey?: string;
  requestHash?: string;
  agentSpendApplied?: boolean;
  settlementWarning?: string;
  // PayPal Sandbox specifics
  paypalOrderId?: string;
  paypalCaptureId?: string;
  paypalStatus?: string;
  paypalFee?: { value: string; currency_code: string };
  isRealPayPalSettlement?: boolean;
  reconciledAt?: string;
  refundId?: string;
  refundedAt?: string;
  refundReason?: string;
  refundAmount?: number;
  agentSpendReversed?: boolean;
  isSimulation?: boolean;
}

export interface ServerApprovalRequest {
  id: string;
  transactionId: string;
  agentId: string;
  agentName: string;
  agentRole: string;
  vendor: string;
  category: string;
  amount: number;
  submittedAt: string;
  urgency: 'STANDARD' | 'TIME_SENSITIVE' | 'EXPEDITE';
  triggerReason: string;
  rationale: string;
  riskScore: number;
  monthlyBudgetImpactPct: number;
  policyViolations: string[];
  escalationReasons: string[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface ServerAuditLog {
  id: string;
  timestamp: string;
  actorType: 'AI_AGENT' | 'HUMAN_OPERATOR' | 'SYSTEM_GOVERNOR' | 'SECURITY_RULE';
  actorName: string;
  actorEmail?: string;
  action: string;
  category: 'TRANSACTION' | 'APPROVAL' | 'POLICY_CHANGE' | 'SECURITY_TRIGGER' | 'AGENT_STATE' | 'SIMULATION';
  severity: 'INFO' | 'NOTICE' | 'WARNING' | 'CRITICAL';
  details: string;
  ipAddress?: string;
  metadata?: Record<string, any>;
  previousHash: string;
  entryHash: string;
}
