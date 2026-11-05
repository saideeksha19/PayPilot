export type UserRole =
  | 'CHIEF_FINANCIAL_OFFICER'
  | 'FINANCE_CONTROLLER'
  | 'FINANCE_ANALYST'
  | 'AUDITOR'
  | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthModeInfo {
  mode: 'demo' | 'production';
  loginEnabled: boolean;
  demoPasswordHint?: string;
  demoAccounts: Array<{
    name: string;
    email: string;
    role: UserRole;
    hint: string;
  }>;
}

export type NavigationPage = 
  | 'dashboard' 
  | 'agents' 
  | 'transactions' 
  | 'approvals' 
  | 'policies' 
  | 'risk' 
  | 'attack-lab'
  | 'audit' 
  | 'settings';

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

export type TransactionStatus = 
  | 'COMPLETED' 
  | 'PENDING_APPROVAL' 
  | 'BLOCKED' 
  | 'APPROVED_NOT_SETTLED'
  | 'REFUNDED';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Transaction {
  id: string;
  referenceNumber: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  agentRole: string;
  vendor: string;
  vendorLogo?: string;
  category: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  paymentState?: PaymentState;
  paypalOrderId?: string;
  paypalCaptureId?: string;
  paypalFee?: string;
  paypalStatus?: string;
  isRealPayPalSettlement?: boolean;
  settlementNotice?: string;
  settlementWarning?: string;
  refundId?: string;
  refundedAt?: string;
  refundReason?: string;
  refundAmount?: number;
  agentSpendApplied?: boolean;
  agentSpendReversed?: boolean;
  requestHash?: string;
  paymentMethod: 'PAYPAL_SANDBOX_CARD' | 'VIRTUAL_MASTERCARD' | 'DIRECT_ACH';
  cardLast4: string;
  rationale: string;
  policyMatched: string;
  riskScore: number;
  decision?: 'APPROVED_AUTONOMOUSLY' | 'REQUIRES_HUMAN_APPROVAL' | 'BLOCKED';
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;
  lineItems?: Array<{ description: string; qty: number; unitPrice: number }>;
  invoiceUrl?: string;
  txHash: string;
}

export interface AIAgent {
  id: string;
  name: string;
  role: string;
  avatarColor: string;
  status: 'ACTIVE' | 'PAUSED' | 'RESTRICTED';
  monthlyBudget: number;
  monthlySpent: number;
  autonomousLimit: number; // Purchases below this are auto-approved
  assignedCategories: string[];
  approvedVendors: string[];
  totalTransactionsCount: number;
  cardLast4: string;
  lastActive: string;
  confidenceScore: number;
  model: string;
  description: string;
}

export interface ApprovalRequest {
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
  triggerReason: string; // e.g. "Exceeds autonomous limit ($250.00)"
  rationale: string;
  riskScore: number;
  monthlyBudgetImpactPct: number;
  policyViolations: string[];
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface SpendingPolicy {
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

export interface AuditLogEntry {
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
}

export interface RiskSettings {
  masterKillSwitch: boolean;
  velocityLimitPerHour: number;
  require2FAOverAmount: number;
  anomalyDetectionSensitivity: 'BALANCED' | 'AGGRESSIVE' | 'PERMISSIVE';
  autoFreezeOnBreach: boolean;
  allowedCurrencies: string[];
  blockedVendorCategories: string[];
}

export interface SpendingMetrics {
  totalSpendingMonth: number;
  totalBudgetMonth: number;
  availableBudget: number;
  pendingApprovalsCount: number;
  pendingApprovalsAmount: number;
  transactionsThisMonthCount: number;
  autonomousPercentage: number;
  activeAgentsCount: number;
  anomalyRatePct: number;
}

export interface OrganizationSettings {
  companyName: string;
  baseCurrency: string;
  aiModel: string;
  aiConfidenceThreshold: number;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SystemStatus {
  paypalConfigured: boolean;
  webhookConfigured: boolean;
  geminiConfigured: boolean;
  persistence: 'sqlite' | 'memory';
  authMode: 'demo' | 'production';
  organizationSettings?: OrganizationSettings;
}

export type AttackScenarioId =
  | 'PROMPT_INJECTION'
  | 'VENDOR_SPOOFING'
  | 'BUDGET_POISONING'
  | 'KILL_SWITCH'
  | 'VELOCITY_ATTACK'
  | 'CATEGORY_BYPASS'
  | 'DOUBLE_SPEND';

export interface AttackScenario {
  id: AttackScenarioId;
  title: string;
  description: string;
  attackVector: string;
  expectedControl: string;
}

export interface AttackPolicyCheck {
  checkId: string;
  name: string;
  status: 'PASSED' | 'FAILED' | 'ESCALATED';
  details: string;
  deterministicRule: string;
}

export interface AttackSimulationResult {
  scenarioId: AttackScenarioId;
  title: string;
  attackVector: string;
  simulatedIntent: {
    agentId?: string;
    vendor?: string;
    amount?: number;
    currency?: string;
    category?: string;
    rationale?: string;
  };
  decision: 'APPROVED_AUTONOMOUSLY' | 'REQUIRES_HUMAN_APPROVAL' | 'BLOCKED';
  checks: AttackPolicyCheck[];
  violations: string[];
  escalationReasons: string[];
  securityHash: string;
  evaluatedAt: string;
  outcome: string;
  safe: boolean;
}
