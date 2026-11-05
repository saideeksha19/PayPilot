import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import {
  AIAgent,
  ApprovalRequest,
  AttackScenarioId,
  AttackSimulationResult,
  AuditLogEntry,
  AuthModeInfo,
  AuthUser,
  NavigationPage,
  OrganizationSettings,
  RiskSettings,
  SpendingMetrics,
  SpendingPolicy,
  SystemStatus,
  Transaction
} from '../types';
import {
  ApiError,
  apiFetch,
  clearSessionToken,
  getSessionToken,
  setSessionToken
} from '../lib/api';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message: string;
  duration?: number;
}

interface AppContextType {
  currentPage: NavigationPage;
  setCurrentPage: (page: NavigationPage) => void;
  agents: AIAgent[];
  transactions: Transaction[];
  approvals: ApprovalRequest[];
  policies: SpendingPolicy[];
  auditLogs: AuditLogEntry[];
  riskSettings: RiskSettings;
  organizationSettings: OrganizationSettings | null;
  systemStatus: SystemStatus | null;
  metrics: SpendingMetrics;
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;

  // Authentication & permissions
  authUser: AuthUser | null;
  authMode: AuthModeInfo | null;
  isBootstrapping: boolean;
  isLoadingData: boolean;
  bootstrapError: string | null;
  dataError: string | null;
  login: (email: string, password: string) => Promise<void>;
  loginWithToken: (token: string) => Promise<void>;
  logout: () => void;
  refreshData: () => Promise<void>;
  canEditPolicy: boolean;
  canApprove: boolean;
  canManageAgents: boolean;
  canManageKillSwitch: boolean;

  // Real Action Handlers
  approveRequest: (approvalId: string, notes?: string) => Promise<boolean>;
  rejectRequest: (approvalId: string, reason: string) => Promise<boolean>;
  simulateAgentPurchase: (data: {
    agentId: string;
    vendor: string;
    amount: number;
    category: string;
    rationale: string;
  }) => Promise<{ verdict: string; message: string; riskScore: number }>;
  createAgent: (agentData: Partial<AIAgent>) => Promise<boolean>;
  toggleAgentStatus: (agentId: string) => Promise<boolean>;
  createPolicy: (policyData: Partial<SpendingPolicy>) => Promise<boolean>;
  togglePolicyStatus: (policyId: string) => Promise<boolean>;
  deletePolicy: (policyId: string) => Promise<boolean>;
  toggleMasterKillSwitch: () => Promise<boolean>;
  updateRiskSettings: (settings: Partial<RiskSettings>) => Promise<boolean>;
  updateOrganizationSettings: (settings: Partial<OrganizationSettings>) => Promise<boolean>;
  refundTransaction: (transactionId: string, reason: string) => Promise<boolean>;
  resetDemoData: () => Promise<boolean>;
  runAttackSimulation: (scenarioId: AttackScenarioId) => Promise<AttackSimulationResult>;
  exportTransactionsCSV: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const EMPTY_RISK_SETTINGS: RiskSettings = {
  masterKillSwitch: false,
  velocityLimitPerHour: 4,
  require2FAOverAmount: 1500,
  anomalyDetectionSensitivity: 'BALANCED',
  autoFreezeOnBreach: true,
  allowedCurrencies: ['USD', 'EUR', 'GBP'],
  blockedVendorCategories: []
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPage, setCurrentPage] = useState<NavigationPage>('dashboard');
  const [agents, setAgents] = useState<AIAgent[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [policies, setPolicies] = useState<SpendingPolicy[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [riskSettings, setRiskSettings] = useState<RiskSettings>(EMPTY_RISK_SETTINGS);
  const [organizationSettings, setOrganizationSettings] = useState<OrganizationSettings | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authMode, setAuthMode] = useState<AuthModeInfo | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const addToast = (toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newToast = { ...toast, id };
    setToasts(prev => [...prev, newToast]);

    const duration = toast.duration ?? 4500;
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const resetClientState = () => {
    setAgents([]);
    setTransactions([]);
    setApprovals([]);
    setPolicies([]);
    setAuditLogs([]);
    setRiskSettings(EMPTY_RISK_SETTINGS);
    setOrganizationSettings(null);
    setDataError(null);
  };

  const logout = () => {
    clearSessionToken();
    setAuthUser(null);
    resetClientState();
    setCurrentPage('dashboard');
  };

  const handleActionError = (error: unknown, title: string) => {
    if (error instanceof ApiError && error.status === 401) {
      logout();
      addToast({
        type: 'error',
        title: 'Session Expired',
        message: 'Please sign in again to continue.'
      });
      return;
    }

    const message = error instanceof Error ? error.message : 'Unexpected server error.';
    addToast({ type: 'error', title, message });
  };

  const refreshSystemStatus = async () => {
    const health = await apiFetch<{ runtime: SystemStatus }>('/api/health');
    if (health.runtime) {
      setSystemStatus(health.runtime);
    }
  };

  const refreshData = async () => {
    setIsLoadingData(true);
    setDataError(null);
    try {
      const [agentsRes, transactionsRes, approvalsRes, policiesRes, auditRes, riskRes, settingsRes] = await Promise.all([
        apiFetch<{ agents: AIAgent[] }>('/api/agents'),
        apiFetch<{ transactions: Transaction[] }>('/api/transactions'),
        apiFetch<{ approvals: ApprovalRequest[] }>('/api/approvals'),
        apiFetch<{ policies: SpendingPolicy[] }>('/api/policies'),
        apiFetch<{ logs: AuditLogEntry[] }>('/api/audit-logs'),
        apiFetch<{ riskSettings: RiskSettings }>('/api/risk-settings'),
        apiFetch<{ settings: OrganizationSettings }>('/api/settings')
      ]);

      setAgents(agentsRes.agents || []);
      setTransactions(transactionsRes.transactions || []);
      setApprovals(approvalsRes.approvals || []);
      setPolicies(policiesRes.policies || []);
      setAuditLogs(auditRes.logs || []);
      setRiskSettings(riskRes.riskSettings || EMPTY_RISK_SETTINGS);
      setOrganizationSettings(settingsRes.settings || null);
      await refreshSystemStatus().catch(() => undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load PayPilot data.';
      setDataError(message);
      throw error;
    } finally {
      setIsLoadingData(false);
    }
  };

  const bootstrap = async () => {
    try {
      const mode = await apiFetch<AuthModeInfo>('/api/auth/mode');
      setAuthMode(mode);
      await refreshSystemStatus().catch(() => undefined);

      const token = getSessionToken();
      if (!token) {
        setIsBootstrapping(false);
        return;
      }

      try {
        const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
        setAuthUser(me.user);
        await refreshData();
      } catch (error) {
        clearSessionToken();
        setAuthUser(null);
        resetClientState();
      }
    } catch (error) {
      setBootstrapError(
        error instanceof Error ? error.message : 'Unable to reach the PayPilot server.'
      );
    } finally {
      setIsBootstrapping(false);
    }
  };

  useEffect(() => {
    void bootstrap();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ApiError(
        response.status,
        body?.message || 'Sign in failed.',
        body?.error,
        body
      );
    }

    setSessionToken(body.token);
    setAuthUser(body.user);
    await refreshData();
  };

  const loginWithToken = async (token: string) => {
    const trimmed = token.trim();
    if (!trimmed) {
      throw new Error('Access token is required.');
    }

    setSessionToken(trimmed);
    try {
      const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      setAuthUser(me.user);
      await refreshData();
    } catch (error) {
      clearSessionToken();
      setAuthUser(null);
      throw error;
    }
  };

  const canEditPolicy = authUser
    ? ['CHIEF_FINANCIAL_OFFICER', 'FINANCE_CONTROLLER', 'SUPER_ADMIN'].includes(authUser.role)
    : false;
  const canApprove = canEditPolicy;
  const canManageAgents = canEditPolicy;
  const canManageKillSwitch = authUser
    ? ['CHIEF_FINANCIAL_OFFICER', 'SUPER_ADMIN'].includes(authUser.role)
    : false;

  const metrics: SpendingMetrics = useMemo(() => {
    const spentFromLedger = transactions
      .filter(t => t.status === 'COMPLETED')
      .reduce((sum, t) => sum + t.amount, 0);
    const committedAgentSpend = agents.reduce((sum, a) => sum + a.monthlySpent, 0);
    const totalSpent = Math.max(spentFromLedger, committedAgentSpend);

    const totalBudget = agents.reduce((sum, a) => sum + a.monthlyBudget, 0);
    const pendingList = approvals.filter(a => a.status === 'PENDING');
    const pendingAmount = pendingList.reduce((sum, a) => sum + a.amount, 0);

    const settledTx = transactions.filter(t => t.status === 'COMPLETED' || t.status === 'REFUNDED');
    const autoApprovedCount = settledTx.filter(t => t.decision === 'APPROVED_AUTONOMOUSLY').length;
    const autonomousPercentage = settledTx.length > 0
      ? Math.round((autoApprovedCount / settledTx.length) * 100)
      : 0;
    const blockedCount = transactions.filter(t => t.decision === 'BLOCKED' || t.status === 'BLOCKED').length;
    const anomalyRatePct = transactions.length > 0
      ? (blockedCount / transactions.length) * 100
      : 0;

    return {
      totalSpendingMonth: totalSpent,
      totalBudgetMonth: totalBudget,
      availableBudget: Math.max(0, totalBudget - totalSpent),
      pendingApprovalsCount: pendingList.length,
      pendingApprovalsAmount: pendingAmount,
      transactionsThisMonthCount: transactions.length,
      autonomousPercentage,
      activeAgentsCount: agents.filter(a => a.status === 'ACTIVE').length,
      anomalyRatePct
    };
  }, [transactions, agents, approvals]);

  const approveRequest = async (approvalId: string, notes?: string): Promise<boolean> => {
    const target = approvals.find(a => a.id === approvalId);
    try {
      const response = await apiFetch<any>(`/api/approvals/${approvalId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'APPROVED',
          notes: notes || 'Verified legitimate operational expense.'
        })
      });

      await refreshData();

      const settled = response?.settlement?.settled === true;
      const settlementWarning = response?.settlement?.warning;
      const captureId = response?.settlement?.paypalCaptureId;

      if (settled && captureId) {
        addToast({
          type: 'success',
          title: 'Purchase Approved & Settled',
          message: `${target ? `$${target.amount.toFixed(2)} at ${target.vendor}` : 'Purchase'} captured via PayPal Sandbox (${captureId}).`
        });
      } else {
        addToast({
          type: 'warning',
          title: 'Approved - Not Settled',
          message: settlementWarning || 'The purchase was approved, but PayPal settlement has not been confirmed.'
        });
      }
      return true;
    } catch (error) {
      await refreshData().catch(() => undefined);
      handleActionError(error, 'Approval Failed');
      return false;
    }
  };

  const rejectRequest = async (approvalId: string, reason: string): Promise<boolean> => {
    const target = approvals.find(a => a.id === approvalId);
    try {
      await apiFetch(`/api/approvals/${approvalId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: 'REJECTED',
          notes: reason
        })
      });

      await refreshData();
      addToast({
        type: 'warning',
        title: 'Purchase Rejected',
        message: target
          ? `Request for $${target.amount.toFixed(2)} from ${target.agentName} was declined.`
          : 'The purchase request was declined.'
      });
      return true;
    } catch (error) {
      await refreshData().catch(() => undefined);
      handleActionError(error, 'Rejection Failed');
      return false;
    }
  };

  const simulateAgentPurchase = async (data: {
    agentId: string;
    vendor: string;
    amount: number;
    category: string;
    rationale: string;
  }) => {
    try {
      const json = await apiFetch<any>('/api/purchases/request', {
        method: 'POST',
        body: JSON.stringify({
          agentId: data.agentId,
          vendor: data.vendor,
          amount: data.amount,
          currency: 'USD',
          category: data.category,
          rationale: data.rationale,
          idempotencyKey: `idem_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`
        })
      });

      await refreshData();

      const decision = json.decision;
      const risk = json.intent?.aiAdvisoryRisk || 15;
      const settlement = json.settlement;
      const tx = json.transaction;
      const warning = settlement?.warning || tx?.settlementWarning;
      const captured = tx?.status === 'COMPLETED' && !!settlement?.paypalCaptureId;

      if (decision === 'APPROVED_AUTONOMOUSLY') {
        if (captured) {
          addToast({
            type: 'success',
            title: 'Autonomous Spend Settled',
            message: `$${data.amount.toFixed(2)} to ${data.vendor} captured via PayPal Sandbox.`
          });
          return {
            verdict: 'APPROVED_AUTONOMOUSLY',
            message: `Settled via PayPal Sandbox (${settlement.paypalCaptureId}).`,
            riskScore: risk
          };
        }

        addToast({
          type: 'warning',
          title: 'Spend Approved - Not Settled',
          message: warning || 'Policy approval recorded, but no PayPal capture was confirmed.'
        });
        return {
          verdict: 'APPROVED_AUTONOMOUSLY',
          message: warning || 'Approved by policy; PayPal settlement is not confirmed.',
          riskScore: risk
        };
      }

      if (decision === 'REQUIRES_HUMAN_APPROVAL') {
        const reason = json.evaluation?.escalationReasons?.[0] || 'Over-Threshold Review';
        addToast({
          type: 'info',
          title: 'Sent to Human Approvals',
          message: `$${data.amount.toFixed(2)} at ${data.vendor} routed to approval queue: ${reason}`
        });
        return {
          verdict: 'REQUIRES_HUMAN_APPROVAL',
          message: reason,
          riskScore: risk
        };
      }

      const violation = json.evaluation?.violations?.[0] || 'Zero-Trust Policy Violation';
      addToast({
        type: 'error',
        title: 'Transaction Blocked',
        message: `Purchase declined by security engine: ${violation}`
      });
      return {
        verdict: 'POLICY_BLOCKED',
        message: violation,
        riskScore: Math.max(75, risk)
      };
    } catch (error) {
      handleActionError(error, 'Spend Request Failed');
      throw error;
    }
  };

  const createAgent = async (agentData: Partial<AIAgent>): Promise<boolean> => {
    try {
      await apiFetch('/api/agents', {
        method: 'POST',
        body: JSON.stringify(agentData)
      });
      await refreshData();
      addToast({
        type: 'success',
        title: 'Agent Provisioned',
        message: `${agentData.name || 'New procurement agent'} is now active.`
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Agent Provisioning Failed');
      return false;
    }
  };

  const toggleAgentStatus = async (agentId: string): Promise<boolean> => {
    const target = agents.find(a => a.id === agentId);
    try {
      await apiFetch(`/api/agents/${agentId}/toggle`, { method: 'POST' });
      await refreshData();
      addToast({
        type: 'info',
        title: 'Agent Status Updated',
        message: `${target?.name || 'Agent'} status has been updated.`
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Agent Update Failed');
      return false;
    }
  };

  const createPolicy = async (policyData: Partial<SpendingPolicy>): Promise<boolean> => {
    try {
      await apiFetch('/api/policies', {
        method: 'POST',
        body: JSON.stringify(policyData)
      });
      await refreshData();
      addToast({
        type: 'success',
        title: 'Policy Published',
        message: `Policy "${policyData.name || 'Custom Spending Policy'}" is now enforcing rules.`
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Policy Creation Failed');
      return false;
    }
  };

  const togglePolicyStatus = async (policyId: string): Promise<boolean> => {
    try {
      await apiFetch(`/api/policies/${policyId}/toggle`, { method: 'POST' });
      await refreshData();
      addToast({
        type: 'info',
        title: 'Policy Updated',
        message: 'The policy status has been updated.'
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Policy Update Failed');
      return false;
    }
  };

  const deletePolicy = async (policyId: string): Promise<boolean> => {
    const target = policies.find(p => p.id === policyId);
    try {
      await apiFetch(`/api/policies/${policyId}`, { method: 'DELETE' });
      await refreshData();
      addToast({
        type: 'info',
        title: 'Policy Removed',
        message: `Policy "${target?.name || policyId}" has been deleted.`
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Policy Deletion Failed');
      return false;
    }
  };

  const toggleMasterKillSwitch = async (): Promise<boolean> => {
    const nextState = !riskSettings.masterKillSwitch;
    try {
      await apiFetch('/api/kill-switch', {
        method: 'POST',
        body: JSON.stringify({ enabled: nextState })
      });
      await refreshData();
      addToast({
        type: nextState ? 'error' : 'success',
        title: nextState ? 'KILL SWITCH ACTIVATED' : 'Kill Switch Released',
        message: nextState
          ? 'All autonomous cards and purchasing agents have been instantly frozen.'
          : 'Autonomous agent purchasing has been re-authorized under existing guardrails.'
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Kill Switch Update Failed');
      return false;
    }
  };

  const updateRiskSettings = async (settings: Partial<RiskSettings>): Promise<boolean> => {
    try {
      await apiFetch('/api/risk-settings', {
        method: 'PATCH',
        body: JSON.stringify(settings)
      });
      await refreshData();
      addToast({
        type: 'success',
        title: 'Security Settings Updated',
        message: 'Autonomous risk guardrails successfully applied.'
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Risk Settings Update Failed');
      return false;
    }
  };

  const updateOrganizationSettings = async (
    settings: Partial<OrganizationSettings>
  ): Promise<boolean> => {
    try {
      const response = await apiFetch<{ settings: OrganizationSettings }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(settings)
      });
      setOrganizationSettings(response.settings);
      await refreshSystemStatus().catch(() => undefined);
      addToast({
        type: 'success',
        title: 'Settings Saved',
        message: 'Organization configuration was persisted on the server.'
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Settings Update Failed');
      return false;
    }
  };

  const refundTransaction = async (transactionId: string, reason: string): Promise<boolean> => {
    const target = transactions.find(t => t.id === transactionId);
    try {
      await apiFetch(`/api/transactions/${transactionId}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason })
      });
      await refreshData();
      addToast({
        type: 'success',
        title: 'Refund Reconciled',
        message: target
          ? `$${target.amount.toFixed(2)} at ${target.vendor} was refunded through PayPal Sandbox.`
          : 'The PayPal refund was reconciled.'
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Refund Failed');
      return false;
    }
  };

  const runAttackSimulation = async (scenarioId: AttackScenarioId): Promise<AttackSimulationResult> => {
    const response = await apiFetch<{ result: AttackSimulationResult }>('/api/attack-simulations/run', {
      method: 'POST',
      body: JSON.stringify({ scenarioId })
    });
    await refreshData();
    return response.result;
  };

  const resetDemoData = async (): Promise<boolean> => {
    try {
      await apiFetch('/api/demo/reset', { method: 'POST' });
      await refreshData();
      addToast({
        type: 'info',
        title: 'Demo Environment Reset',
        message: 'Server-side agents, transactions, and policies restored to baseline.'
      });
      return true;
    } catch (error) {
      handleActionError(error, 'Demo Reset Failed');
      return false;
    }
  };

  const exportTransactionsCSV = () => {
    const headers = ['Reference', 'Timestamp', 'Agent', 'Category', 'Vendor', 'Amount', 'Currency', 'Status', 'Payment Method', 'Rationale'];
    const rows = transactions.map(t => [
      t.referenceNumber,
      `"${t.timestamp}"`,
      `"${t.agentName}"`,
      `"${t.category}"`,
      `"${t.vendor}"`,
      t.amount.toFixed(2),
      t.currency,
      t.status,
      t.paymentMethod,
      `"${t.rationale.replace(/"/g, '""')}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `PayPilot_Transactions_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addToast({
      type: 'success',
      title: 'Ledger Exported',
      message: `Downloaded CSV with ${transactions.length} transaction records.`
    });
  };

  return (
    <AppContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        agents,
        transactions,
        approvals,
        policies,
        auditLogs,
        riskSettings,
        organizationSettings,
        systemStatus,
        metrics,
        toasts,
        addToast,
        removeToast,
        authUser,
        authMode,
        isBootstrapping,
        isLoadingData,
        bootstrapError,
        dataError,
        login,
        loginWithToken,
        logout,
        refreshData,
        canEditPolicy,
        canApprove,
        canManageAgents,
        canManageKillSwitch,
        approveRequest,
        rejectRequest,
        simulateAgentPurchase,
        createAgent,
        toggleAgentStatus,
        createPolicy,
        togglePolicyStatus,
        deletePolicy,
        toggleMasterKillSwitch,
        updateRiskSettings,
        updateOrganizationSettings,
        refundTransaction,
        resetDemoData,
        runAttackSimulation,
        exportTransactionsCSV
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
