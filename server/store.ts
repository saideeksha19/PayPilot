import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { 
  OrganizationSettings,
  ServerAgent, 
  ServerApprovalRequest, 
  ServerAuditLog, 
  ServerPolicy, 
  ServerRiskSettings, 
  ServerTransaction 
} from './types';
import { AuditLedger } from './audit';

export interface IdempotencyRecord {
  status: 'IN_FLIGHT' | 'RESOLVED';
  requestHash: string;
  response?: any;
  createdAt: number;
  updatedAt: number;
}

export type ApprovalResolutionResult =
  | { ok: true; approval: ServerApprovalRequest; transaction?: ServerTransaction }
  | { ok: false; code: 'NOT_FOUND' | 'ALREADY_RESOLVED'; approval?: ServerApprovalRequest };

export interface ServerStoreOptions {
  dbPath?: string | null;
}

interface PersistedState {
  version: 1;
  savedAt: string;
  agents: ServerAgent[];
  policies: ServerPolicy[];
  riskSettings: ServerRiskSettings;
  transactions: ServerTransaction[];
  approvals: ServerApprovalRequest[];
  auditLogs: ServerAuditLog[];
  agentVelocityTimestamps: Array<[string, number[]]>;
  requestFingerprints: Array<[string, number]>;
  idempotencyRecords: Array<[string, IdempotencyRecord]>;
  organizationSettings?: OrganizationSettings;
  processedWebhookEvents?: Array<[string, number]>;
}

export class ServerStore {
  private agents: Map<string, ServerAgent> = new Map();
  private policies: Map<string, ServerPolicy> = new Map();
  private riskSettings: ServerRiskSettings;
  private organizationSettings: OrganizationSettings;
  private transactions: ServerTransaction[] = [];
  private approvals: Map<string, ServerApprovalRequest> = new Map();
  private auditLedger: AuditLedger;
  private db: DatabaseSync | null = null;
  private dbPath: string | null = null;
  private persisting = false;

  // Security Tracking Caches
  private agentVelocityTimestamps: Map<string, number[]> = new Map();
  private requestFingerprints: Map<string, number> = new Map(); // fingerprint -> timestamp
  private idempotencyRecords: Map<string, IdempotencyRecord> = new Map();
  private processedWebhookEvents: Map<string, number> = new Map();

  constructor(options: ServerStoreOptions = {}) {
    this.riskSettings = this.getDefaultRiskSettings();
    this.organizationSettings = this.getDefaultOrganizationSettings();
    this.openDatabase(options.dbPath || null);

    const loaded = this.loadPersistedState();
    this.auditLedger = new AuditLedger(
      loaded ? this.getPersistedAuditLogs() : [],
      () => this.persist()
    );

    if (!loaded) {
      this.seedBaseline();
      this.persist();
    }
  }

  public close(): void {
    this.db?.close();
    this.db = null;
  }

  private openDatabase(dbPath: string | null): void {
    if (!dbPath) return;
    this.dbPath = dbPath;

    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS paypilot_state (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  private loadPersistedState(): boolean {
    if (!this.db) return false;

    try {
      const row = this.db.prepare('SELECT data FROM paypilot_state WHERE id = 1').get() as { data?: string } | undefined;
      if (!row?.data) return false;

      const state = JSON.parse(row.data) as PersistedState;
      if (!state || state.version !== 1) return false;

      this.agents = new Map((state.agents || []).map(a => [a.id, a]));
      this.policies = new Map((state.policies || []).map(p => [p.id, p]));
      this.riskSettings = { ...this.getDefaultRiskSettings(), ...(state.riskSettings || {}) };
      this.organizationSettings = {
        ...this.getDefaultOrganizationSettings(),
        ...(state.organizationSettings || {})
      };
      this.transactions = Array.isArray(state.transactions) ? state.transactions : [];
      this.approvals = new Map((state.approvals || []).map(a => [a.id, a]));
      this.agentVelocityTimestamps = new Map(state.agentVelocityTimestamps || []);
      this.requestFingerprints = new Map(state.requestFingerprints || []);
      // No request can still be in flight after a restart, so stale in-flight
      // records are safely expired to allow a clean retry.
      this.idempotencyRecords = new Map(
        (state.idempotencyRecords || []).filter(([, record]) => record.status !== 'IN_FLIGHT')
      );
      const webhookCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      this.processedWebhookEvents = new Map(
        (state.processedWebhookEvents || []).filter(([, timestamp]) => {
          return typeof timestamp === 'number' && timestamp >= webhookCutoff;
        })
      );
      this.loadedAuditLogs = Array.isArray(state.auditLogs) ? state.auditLogs : [];
      return true;
    } catch (err) {
      console.error('Failed to load PayPilot SQLite state; starting from baseline.', err);
      return false;
    }
  }

  private loadedAuditLogs: ServerAuditLog[] = [];

  private getPersistedAuditLogs(): ServerAuditLog[] {
    return this.loadedAuditLogs;
  }

  private persist(): void {
    if (!this.db || !this.dbPath || this.persisting) return;

    this.persisting = true;
    try {
      const state: PersistedState = {
        version: 1,
        savedAt: new Date().toISOString(),
        agents: Array.from(this.agents.values()),
        policies: Array.from(this.policies.values()),
        riskSettings: this.riskSettings,
        transactions: this.transactions,
        approvals: Array.from(this.approvals.values()),
        auditLogs: this.auditLedger ? this.auditLedger.getLogs() : [],
        agentVelocityTimestamps: Array.from(this.agentVelocityTimestamps.entries()),
        requestFingerprints: Array.from(this.requestFingerprints.entries()),
        idempotencyRecords: Array.from(this.idempotencyRecords.entries()),
        organizationSettings: this.organizationSettings,
        processedWebhookEvents: Array.from(this.processedWebhookEvents.entries())
      };

      this.db.prepare(`
        INSERT INTO paypilot_state (id, data, updated_at)
        VALUES (1, ?, ?)
        ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
      `).run(JSON.stringify(state), state.savedAt);
    } catch (err) {
      console.error('Failed to persist PayPilot state to SQLite.', err);
    } finally {
      this.persisting = false;
    }
  }

  private getDefaultRiskSettings(): ServerRiskSettings {
    return {
      masterKillSwitch: false,
      velocityLimitPerHour: 4,
      require2FAOverAmount: 1500,
      anomalyDetectionSensitivity: 'BALANCED',
      autoFreezeOnBreach: true,
      allowedCurrencies: ['USD', 'EUR', 'GBP'],
      blockedVendorCategories: [
        'Gambling & Lotteries',
        'Cryptocurrency Exchanges',
        'Unregistered P2P Transfers',
        'Luxury Goods Retailers',
        'Weapons & Ammunition'
      ],
      globalBlacklistedVendors: [
        'Unverified Crypto Ads',
        'Anonymous P2P Crypto Exchange',
        'DarkNet Hosting',
        'CryptoExchanges',
        'Offshore Casino',
        'Untrusted VPNs',
        'Unverified Offshore Exchange'
      ]
    };
  }

  private getDefaultOrganizationSettings(): OrganizationSettings {
    return {
      companyName: 'PayPilot Autonomous Finance',
      baseCurrency: 'USD',
      aiModel: 'gemini-3.8-flash',
      aiConfidenceThreshold: 92
    };
  }

  public seedBaseline() {
    this.auditLedger = new AuditLedger([], () => this.persist());
    this.agents.clear();
    this.policies.clear();
    this.riskSettings = this.getDefaultRiskSettings();
    this.organizationSettings = this.getDefaultOrganizationSettings();
    this.transactions = [];
    this.approvals.clear();
    this.agentVelocityTimestamps.clear();
    this.requestFingerprints.clear();
    this.idempotencyRecords.clear();
    this.processedWebhookEvents.clear();

    // Baseline Agents
    const initialAgents: ServerAgent[] = [
      {
        id: 'agent_devops_01',
        name: 'DevOps Sentinel Agent',
        role: 'Infrastructure & Compute Scaling',
        avatarColor: '#0070BA',
        status: 'ACTIVE',
        monthlyBudget: 8000,
        monthlySpent: 5240.80,
        autonomousLimit: 350,
        assignedCategories: ['Cloud Infrastructure', 'Monitoring', 'DNS & Domains'],
        approvedVendors: ['AWS Cloud Services', 'Google Cloud Platform', 'Cloudflare Enterprise', 'Datadog Monitoring'],
        totalTransactionsCount: 48,
        cardLast4: '4491',
        lastActive: '6 mins ago',
        confidenceScore: 99.4,
        model: 'gemini-3.8-flash',
        description: 'Monitors spot instances, serverless autoscaling spikes, and buys reserved compute capacity when unit cost is discounted >20%.'
      },
      {
        id: 'agent_procure_02',
        name: 'ProcureBot Intelligence',
        role: 'Developer Tooling & Model APIs',
        avatarColor: '#00457C',
        status: 'ACTIVE',
        monthlyBudget: 6000,
        monthlySpent: 4120.50,
        autonomousLimit: 200,
        assignedCategories: ['Software & SaaS', 'AI Compute & Models', 'Developer APIs'],
        approvedVendors: ['OpenAI API Platform', 'Anthropic Claude API', 'GitHub Enterprise', 'Vercel Inc.', 'Linear Orbit'],
        totalTransactionsCount: 62,
        cardLast4: '7108',
        lastActive: '18 mins ago',
        confidenceScore: 98.7,
        model: 'gemini-3.8-flash',
        description: 'Procures API usage tokens, model inference balance reloads, and engineering productivity seat licenses.'
      },
      {
        id: 'agent_design_03',
        name: 'Design & Brand Scout',
        role: 'Creative Assets & Prototyping',
        avatarColor: '#0079C1',
        status: 'ACTIVE',
        monthlyBudget: 3000,
        monthlySpent: 1450.00,
        autonomousLimit: 100,
        assignedCategories: ['Software & SaaS', 'Design Assets & Fonts'],
        approvedVendors: ['Figma Professional', 'Adobe Creative Cloud', 'FontFont Foundry', 'IconJar'],
        totalTransactionsCount: 21,
        cardLast4: '8823',
        lastActive: '2 hours ago',
        confidenceScore: 97.2,
        model: 'gemini-3.8-flash',
        description: 'Autonomously manages workspace component libraries, stock media licenses, and designer add-on tool subscriptions.'
      },
      {
        id: 'agent_secops_04',
        name: 'SecOps Compliance Bot',
        role: 'Vulnerability Scanning & SSL',
        avatarColor: '#0D9488',
        status: 'ACTIVE',
        monthlyBudget: 5000,
        monthlySpent: 2890.00,
        autonomousLimit: 400,
        assignedCategories: ['Security & Compliance', 'Cloud Infrastructure'],
        approvedVendors: ['Snyk Security', '1Password Enterprise', 'Let\'s Encrypt / DigiCert', 'Vanta'],
        totalTransactionsCount: 15,
        cardLast4: '3319',
        lastActive: '34 mins ago',
        confidenceScore: 99.8,
        model: 'gemini-3.8-flash',
        description: 'Renews corporate Wildcard SSL certificates, rotates encrypted storage buckets, and expands static security scanner seats.'
      },
      {
        id: 'agent_growth_05',
        name: 'Growth & Ads Experimenter',
        role: 'Autonomous Micro-Ad Campaigns',
        avatarColor: '#4F46E5',
        status: 'PAUSED',
        monthlyBudget: 4000,
        monthlySpent: 2100.00,
        autonomousLimit: 150,
        assignedCategories: ['Marketing & Ads', 'Analytics'],
        approvedVendors: ['Google Ads', 'LinkedIn B2B Ads', 'Twitter / X Ads', 'Segment IO'],
        totalTransactionsCount: 19,
        cardLast4: '6210',
        lastActive: '1 day ago',
        confidenceScore: 91.5,
        model: 'gemini-3.8-flash',
        description: 'Executes multivariate budget tests on top-performing search keywords. Currently paused pending Q4 budget calibration.'
      }
    ];

    initialAgents.forEach(a => this.agents.set(a.id, a));

    // Baseline Policies
    const initialPolicies: ServerPolicy[] = [
      {
        id: 'pol_cloud_01',
        name: 'Cloud Infrastructure Auto-Threshold',
        category: 'Cloud Infrastructure',
        status: 'ACTIVE',
        maxPerTransaction: 1500,
        monthlyBudgetLimit: 12000,
        autonomousThreshold: 350,
        approvalType: 'AUTO_UNDER_THRESHOLD',
        whitelistedVendors: ['AWS Cloud Services', 'Google Cloud Platform', 'Cloudflare Enterprise', 'Datadog Monitoring'],
        blacklistedVendors: ['Untrusted VPNs', 'Crypto Mining Pool Hosting'],
        enforcementLevel: 'STRICT_BLOCK',
        description: 'Permits autonomous compute scaling and spot instance procurement under $350. Any transaction above routes to VP Infrastructure.',
        lastUpdated: '2026-10-28',
        createdBy: 'Finance Ops'
      },
      {
        id: 'pol_saas_02',
        name: 'Developer Tooling & SaaS Guardrail',
        category: 'Software & SaaS',
        status: 'ACTIVE',
        maxPerTransaction: 500,
        monthlyBudgetLimit: 6000,
        autonomousThreshold: 200,
        approvalType: 'AUTO_UNDER_THRESHOLD',
        whitelistedVendors: ['GitHub Enterprise', 'OpenAI API Platform', 'Vercel Inc.', 'Linear Orbit', 'Figma Professional'],
        blacklistedVendors: ['Uncertified Software Vendors'],
        enforcementLevel: 'MANAGER_ESCALATION',
        description: 'Allows AI agents to top up API credits and buy developer tools under $200 instantly without waiting for finance tickets.',
        lastUpdated: '2026-10-30',
        createdBy: 'Engineering Director'
      },
      {
        id: 'pol_sec_03',
        name: 'Enterprise Security & Multi-Sig Tier',
        category: 'Security & Compliance',
        status: 'ACTIVE',
        maxPerTransaction: 5000,
        monthlyBudgetLimit: 10000,
        autonomousThreshold: 400,
        approvalType: 'MULTI_SIG_EXECUTIVE',
        whitelistedVendors: ['Snyk Security', '1Password Enterprise', 'Vanta', 'DigiCert'],
        blacklistedVendors: [],
        enforcementLevel: 'STRICT_BLOCK',
        description: 'Strict multi-sig mandate: Any compliance or security tooling renewal > $1,000 requires 2 human officer approvals.',
        lastUpdated: '2026-11-01',
        createdBy: 'Chief Information Security Officer'
      },
      {
        id: 'pol_ads_04',
        name: 'Marketing Ad-Spend Velocity Cap',
        category: 'Marketing & Ads',
        status: 'ACTIVE',
        maxPerTransaction: 250,
        monthlyBudgetLimit: 4000,
        autonomousThreshold: 150,
        approvalType: 'AUTO_UNDER_THRESHOLD',
        whitelistedVendors: ['Google Ads', 'LinkedIn B2B Ads'],
        blacklistedVendors: ['Unverified Ad Networks', 'Click Farms'],
        enforcementLevel: 'STRICT_BLOCK',
        description: 'Caps autonomous daily ad spend to prevent algorithm budget burnouts. Strict blacklists enforced on sketchy ad exchanges.',
        lastUpdated: '2026-10-15',
        createdBy: 'Head of Growth'
      }
    ];

    initialPolicies.forEach(p => this.policies.set(p.id, p));

    // Baseline Audit
    this.auditLedger.record({
      actorType: 'SYSTEM_GOVERNOR',
      actorName: 'PayPilot Deterministic Core',
      action: 'Deterministic Security Engine Initialized',
      category: 'SECURITY_TRIGGER',
      severity: 'INFO',
      details: 'Deterministic policy validation engine v2.0 armed with zero-trust guardrails.'
    });
  }

  // --- Agents ---
  public getAgent(id: string): ServerAgent | undefined {
    return this.agents.get(id);
  }

  public getAllAgents(): ServerAgent[] {
    return Array.from(this.agents.values());
  }

  public setAgent(agent: ServerAgent): void {
    this.agents.set(agent.id, agent);
    this.persist();
  }

  public createAgent(agent: ServerAgent, actor: string): ServerAgent {
    this.agents.set(agent.id, agent);
    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: 'AI Agent Provisioned',
      category: 'AGENT_STATE',
      severity: 'NOTICE',
      details: `Provisioned agent "${agent.name}" with $${agent.monthlyBudget} budget cap and $${agent.autonomousLimit} autonomous limit.`,
      metadata: { agentId: agent.id, budget: agent.monthlyBudget, limit: agent.autonomousLimit }
    });
    return agent;
  }

  public toggleAgentStatus(id: string, actor: string): ServerAgent | undefined {
    const agent = this.agents.get(id);
    if (!agent) return undefined;
    const nextStatus = agent.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    agent.status = nextStatus;

    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: nextStatus === 'ACTIVE' ? 'Agent Resumed' : 'Agent Paused',
      category: 'AGENT_STATE',
      severity: nextStatus === 'ACTIVE' ? 'INFO' : 'WARNING',
      details: `Agent ${agent.name} (${agent.id}) status set to ${nextStatus}.`,
      metadata: { agentId: id, status: nextStatus }
    });

    return agent;
  }

  // --- Policies ---
  public getAllPolicies(): ServerPolicy[] {
    return Array.from(this.policies.values());
  }

  public getPolicy(id: string): ServerPolicy | undefined {
    return this.policies.get(id);
  }

  public getPolicyForCategory(category: string): ServerPolicy | undefined {
    return Array.from(this.policies.values()).find(
      p => p.status === 'ACTIVE' && p.category.toLowerCase() === category.toLowerCase()
    );
  }

  public addPolicy(policy: ServerPolicy, actor: string): void {
    this.policies.set(policy.id, policy);
    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: 'Spending Policy Created',
      category: 'POLICY_CHANGE',
      severity: 'NOTICE',
      details: `Created deterministic spending policy "${policy.name}" for category ${policy.category}.`,
      metadata: { policyId: policy.id, category: policy.category }
    });
  }

  public setPolicyStatus(id: string, status: 'ACTIVE' | 'DISABLED', actor: string): ServerPolicy | undefined {
    const policy = this.policies.get(id);
    if (!policy) return undefined;
    policy.status = status;
    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: status === 'ACTIVE' ? 'Policy Enabled' : 'Policy Disabled',
      category: 'POLICY_CHANGE',
      severity: 'INFO',
      details: `Policy "${policy.name}" set to ${status}.`,
      metadata: { policyId: id, status }
    });
    return policy;
  }

  public deletePolicy(id: string, actor: string): boolean {
    const policy = this.policies.get(id);
    if (!policy) return false;
    this.policies.delete(id);

    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: 'Spending Policy Deleted',
      category: 'POLICY_CHANGE',
      severity: 'WARNING',
      details: `Deleted policy "${policy.name}" (${id}).`,
      metadata: { policyId: id }
    });
    return true;
  }

  // --- Risk Settings & Kill Switch ---
  public getRiskSettings(): ServerRiskSettings {
    return { ...this.riskSettings };
  }

  public updateRiskSettings(settings: Partial<ServerRiskSettings>, actor: string): ServerRiskSettings {
    this.riskSettings = { ...this.riskSettings, ...settings };
    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: 'Risk Governance Settings Modified',
      category: 'SECURITY_TRIGGER',
      severity: 'NOTICE',
      details: 'Updated server deterministic risk settings and velocity parameters.',
      metadata: settings
    });
    return this.getRiskSettings();
  }

  /**
   * Build an isolated in-memory copy of current fleet/policy state for safe
   * attack simulation. Simulated velocity, fingerprints, and kill-switch state
   * never leak back into the live ledger.
   */
  public createSimulationCopy(): ServerStore {
    const copy = new ServerStore({ dbPath: null });
    copy.agents = new Map(
      Array.from(this.agents.entries()).map(([id, agent]) => [
        id,
        { ...agent, assignedCategories: [...agent.assignedCategories], approvedVendors: [...agent.approvedVendors] }
      ])
    );
    copy.policies = new Map(
      Array.from(this.policies.entries()).map(([id, policy]) => [
        id,
        {
          ...policy,
          whitelistedVendors: [...policy.whitelistedVendors],
          blacklistedVendors: [...policy.blacklistedVendors]
        }
      ])
    );
    copy.riskSettings = {
      ...this.riskSettings,
      allowedCurrencies: [...this.riskSettings.allowedCurrencies],
      blockedVendorCategories: [...this.riskSettings.blockedVendorCategories],
      globalBlacklistedVendors: [...this.riskSettings.globalBlacklistedVendors]
    };
    copy.organizationSettings = { ...this.organizationSettings };
    copy.transactions = [];
    copy.approvals.clear();
    copy.agentVelocityTimestamps.clear();
    copy.requestFingerprints.clear();
    copy.idempotencyRecords.clear();
    copy.processedWebhookEvents.clear();
    return copy;
  }

  public getOrganizationSettings(): OrganizationSettings {
    return { ...this.organizationSettings };
  }

  public updateOrganizationSettings(
    updates: Partial<OrganizationSettings>,
    actor: string
  ): OrganizationSettings {
    this.organizationSettings = {
      ...this.organizationSettings,
      ...updates,
      updatedBy: actor,
      updatedAt: new Date().toISOString()
    };
    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: 'Organization Settings Updated',
      category: 'POLICY_CHANGE',
      severity: 'NOTICE',
      details: `Updated organization configuration: ${Object.keys(updates).join(', ')}.`,
      metadata: updates
    });
    this.persist();
    return this.getOrganizationSettings();
  }

  public setKillSwitch(enabled: boolean, actor: string): boolean {
    this.riskSettings.masterKillSwitch = enabled;
    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: enabled ? 'EMERGENCY FINANCIAL KILL SWITCH ENGAGED' : 'Kill Switch Disengaged',
      category: 'SECURITY_TRIGGER',
      severity: enabled ? 'CRITICAL' : 'NOTICE',
      details: enabled
        ? 'CRITICAL SECURITY ACTION: Master financial kill switch engaged. All autonomous agent spending frozen.'
        : 'Normal operations restored: Autonomous agent purchasing resumed under deterministic guardrails.',
      metadata: { masterKillSwitch: enabled }
    });
    return this.riskSettings.masterKillSwitch;
  }

  // --- Velocity Tracking ---
  public recordAgentTransactionTimestamp(agentId: string, timestamp: number = Date.now()): void {
    const list = this.agentVelocityTimestamps.get(agentId) || [];
    list.push(timestamp);
    this.agentVelocityTimestamps.set(agentId, list);
  }

  public getRecentVelocityCount(agentId: string, windowMs: number = 3600000): number {
    const list = this.agentVelocityTimestamps.get(agentId) || [];
    const now = Date.now();
    const cutoff = now - windowMs;
    // Filter out stale timestamps
    const active = list.filter(t => t >= cutoff);
    this.agentVelocityTimestamps.set(agentId, active);
    return active.length;
  }

  // --- Duplicate Detection / Fingerprint ---
  public isDuplicateFingerprint(fingerprint: string, windowMs: number = 600000): boolean {
    const lastSeen = this.requestFingerprints.get(fingerprint);
    if (!lastSeen) return false;
    const now = Date.now();
    if (now - lastSeen < windowMs) {
      return true;
    }
    // Expired
    this.requestFingerprints.delete(fingerprint);
    return false;
  }

  public recordRequestFingerprint(fingerprint: string, timestamp: number = Date.now()): void {
    this.requestFingerprints.set(fingerprint, timestamp);
  }

  // --- Idempotency ---
  /**
   * Atomically registers an idempotency attempt. The request hash binds the key
   * to one canonical request shape so a key can never replay a different payload.
   */
  public beginIdempotentRequest(
    key: string,
    requestHash: string
  ): { state: 'NEW' } | { state: 'REPLAY'; response: any } | { state: 'IN_FLIGHT' } | { state: 'MISMATCH'; existingRequestHash: string } {
    const existing = this.idempotencyRecords.get(key);
    if (!existing) {
      const now = Date.now();
      this.idempotencyRecords.set(key, {
        status: 'IN_FLIGHT',
        requestHash,
        createdAt: now,
        updatedAt: now
      });
      this.persist();
      return { state: 'NEW' };
    }

    if (existing.requestHash !== requestHash) {
      return { state: 'MISMATCH', existingRequestHash: existing.requestHash };
    }

    if (existing.status === 'IN_FLIGHT') {
      return { state: 'IN_FLIGHT' };
    }

    return { state: 'REPLAY', response: existing.response };
  }

  public completeIdempotentRequest(key: string, response: any): void {
    const existing = this.idempotencyRecords.get(key);
    if (!existing) return;
    existing.status = 'RESOLVED';
    existing.response = response;
    existing.updatedAt = Date.now();
    this.persist();
  }

  public failIdempotentRequest(key: string): void {
    const existing = this.idempotencyRecords.get(key);
    if (existing && existing.status === 'IN_FLIGHT') {
      this.idempotencyRecords.delete(key);
      this.persist();
    }
  }

  // --- Transactions & Approvals ---
  public getAllTransactions(): ServerTransaction[] {
    return [...this.transactions];
  }

  public addTransaction(tx: ServerTransaction): void {
    this.transactions.unshift(tx);
    this.persist();
  }

  public getAllApprovals(): ServerApprovalRequest[] {
    return Array.from(this.approvals.values());
  }

  public getApproval(id: string): ServerApprovalRequest | undefined {
    return this.approvals.get(id);
  }

  public addApproval(appr: ServerApprovalRequest): void {
    this.approvals.set(appr.id, appr);
    this.persist();
  }

  public resolveApproval(id: string, decision: 'APPROVED' | 'REJECTED', notes: string, actor: string): ApprovalResolutionResult {
    const appr = this.approvals.get(id);
    if (!appr) {
      return { ok: false, code: 'NOT_FOUND' };
    }

    // Terminal-state guard: an approval may be resolved exactly once.
    if (appr.status !== 'PENDING') {
      return { ok: false, code: 'ALREADY_RESOLVED', approval: appr };
    }

    appr.status = decision;
    const tx = this.transactions.find(t => t.id === appr.transactionId);
    if (tx) {
      if (decision === 'APPROVED') {
        tx.status = 'APPROVED_NOT_SETTLED';
        tx.paymentState = 'APPROVED';
        tx.approvedBy = actor;
        tx.approvedAt = new Date().toISOString();

        // Spend is committed exactly once, on the PENDING -> APPROVED transition.
        if (!tx.agentSpendApplied) {
          const agent = this.agents.get(appr.agentId);
          if (agent) {
            agent.monthlySpent += appr.amount;
            agent.totalTransactionsCount += 1;
          }
          tx.agentSpendApplied = true;
        }
      } else {
        tx.status = 'BLOCKED';
        tx.paymentState = 'DECLINED';
        tx.rejectedReason = notes;
      }
    }

    this.auditLedger.record({
      actorType: 'HUMAN_OPERATOR',
      actorName: actor,
      action: decision === 'APPROVED' ? 'Pending Purchase Authorized' : 'Pending Purchase Declined',
      category: 'APPROVAL',
      severity: decision === 'APPROVED' ? 'NOTICE' : 'WARNING',
      details: `${decision === 'APPROVED' ? 'Authorized' : 'Declined'} purchase of $${appr.amount.toFixed(2)} at ${appr.vendor} for ${appr.agentName}. Notes: ${notes}`,
      metadata: { approvalId: id, amount: appr.amount, vendor: appr.vendor, decision }
    });

    return { ok: true, approval: appr, transaction: tx };
  }

  public getTransaction(id: string): ServerTransaction | undefined {
    return this.transactions.find(t => t.id === id);
  }

  /**
   * Record a failed settlement without ever leaving the transaction in a
   * COMPLETED state. Committed spend is reversed exactly once.
   */
  public markSettlementFailure(transactionId: string, reason: string): ServerTransaction | undefined {
    const tx = this.transactions.find(t => t.id === transactionId);
    if (!tx) return undefined;

    tx.paymentState = 'FAILED';
    tx.status = 'BLOCKED';
    tx.rejectedReason = reason;

    if (tx.agentSpendApplied) {
      const agent = this.agents.get(tx.agentId);
      if (agent) {
        agent.monthlySpent = Math.max(0, agent.monthlySpent - tx.amount);
        agent.totalTransactionsCount = Math.max(0, agent.totalTransactionsCount - 1);
      }
      tx.agentSpendApplied = false;
    }

    this.auditLedger.record({
      actorType: 'SYSTEM_GOVERNOR',
      actorName: 'PayPilot Settlement Guard',
      action: 'Settlement Failed',
      category: 'TRANSACTION',
      severity: 'CRITICAL',
      details: `Settlement failed for ${tx.referenceNumber}: ${reason}`,
      metadata: { transactionId: tx.id, amount: tx.amount, vendor: tx.vendor }
    });

    this.persist();
    return tx;
  }

  public recordSettlementWarning(transactionId: string, warning: string): ServerTransaction | undefined {
    const tx = this.transactions.find(t => t.id === transactionId);
    if (!tx) return undefined;
    tx.settlementWarning = warning;
    if (tx.paymentState !== 'CAPTURED') {
      tx.status = 'APPROVED_NOT_SETTLED';
    }
    this.persist();
    return tx;
  }

  public claimWebhookEvent(eventId: string): boolean {
    if (!eventId) return false;
    const now = Date.now();
    const ttl = 30 * 24 * 60 * 60 * 1000;
    for (const [id, timestamp] of this.processedWebhookEvents) {
      if (timestamp < now - ttl) this.processedWebhookEvents.delete(id);
    }
    if (this.processedWebhookEvents.has(eventId)) return false;
    this.processedWebhookEvents.set(eventId, now);
    this.persist();
    return true;
  }

  public releaseWebhookEvent(eventId: string): void {
    if (this.processedWebhookEvents.delete(eventId)) {
      this.persist();
    }
  }

  /**
   * Mark a captured transaction refunded and reverse committed agent spend
   * exactly once. Reconciliation is idempotent and never creates money.
   */
  public markTransactionRefunded(
    transactionId: string,
    refund: { refundId: string; amount?: number; reason?: string },
    actor: string
  ): ServerTransaction | undefined {
    const tx = this.transactions.find(t => t.id === transactionId);
    if (!tx) return undefined;

    if (tx.status === 'REFUNDED') {
      return tx;
    }

    tx.paymentState = 'REFUNDED';
    tx.status = 'REFUNDED';
    tx.refundId = refund.refundId;
    tx.refundedAt = new Date().toISOString();
    tx.refundReason = refund.reason || 'PayPal refund reconciled';
    tx.refundAmount = typeof refund.amount === 'number' ? refund.amount : tx.amount;

    if (tx.agentSpendApplied && !tx.agentSpendReversed) {
      const agent = this.agents.get(tx.agentId);
      if (agent) {
        agent.monthlySpent = Math.max(0, agent.monthlySpent - tx.amount);
        agent.totalTransactionsCount = Math.max(0, agent.totalTransactionsCount - 1);
      }
      tx.agentSpendApplied = false;
      tx.agentSpendReversed = true;
    }

    this.auditLedger.record({
      actorType: 'SYSTEM_GOVERNOR',
      actorName: actor,
      action: 'PayPal Refund Reconciled',
      category: 'TRANSACTION',
      severity: 'NOTICE',
      details: `Refund ${refund.refundId} recorded for ${tx.referenceNumber}. Committed spend reversed exactly once.`,
      metadata: {
        transactionId: tx.id,
        refundId: refund.refundId,
        amount: tx.refundAmount,
        vendor: tx.vendor
      }
    });

    this.persist();
    return tx;
  }

  public getAuditLedger(): AuditLedger {
    return this.auditLedger;
  }
}

// Global server singleton
export const serverStore = new ServerStore();
