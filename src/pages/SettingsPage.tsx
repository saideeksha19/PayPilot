import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { 
  Building2, 
  CreditCard, 
  Sparkles, 
  Users, 
  ShieldCheck, 
  RotateCcw, 
  Save, 
  Check, 
  CheckCircle2, 
  AlertCircle,
  Copy,
  RefreshCw,
  ExternalLink,
  Lock,
  Radio
} from 'lucide-react';

interface PayPalConfigState {
  isConfigured: boolean;
  environment: 'SANDBOX' | 'MOCK_UNCONFIGURED';
  baseUrl: string;
  maskedClientId?: string;
  clientConfigured?: boolean;
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  webhookConfigured: boolean;
}

interface TestConnectionResult {
  success: boolean;
  connected: boolean;
  latencyMs?: number;
  message?: string;
  tokenExpiresIn?: number;
  scopes?: string[];
  mode?: string;
  timestamp?: string;
}

export const SettingsPage: React.FC = () => {
  const {
    resetDemoData,
    addToast,
    organizationSettings,
    updateOrganizationSettings,
    authMode,
    authUser,
    canEditPolicy,
    canApprove,
    canManageKillSwitch
  } = useApp();

  const [companyName, setCompanyName] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [aiModel, setAiModel] = useState('gemini-3.8-flash');
  const [confidenceThreshold, setConfidenceThreshold] = useState('92');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Live PayPal Sandbox Status
  const [paypalConfig, setPaypalConfig] = useState<PayPalConfigState | null>(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const fetchPayPalConfig = async () => {
    try {
      const data = await apiFetch<{ config: PayPalConfigState }>('/api/paypal/config');
      setPaypalConfig(data.config);
    } catch {
      // The authenticated view will surface connection errors on explicit actions.
    }
  };

  useEffect(() => {
    fetchPayPalConfig();
  }, []);

  useEffect(() => {
    if (!organizationSettings) return;
    setCompanyName(organizationSettings.companyName);
    setCurrency(organizationSettings.baseCurrency);
    setAiModel(organizationSettings.aiModel);
    setConfidenceThreshold(String(organizationSettings.aiConfidenceThreshold));
  }, [organizationSettings]);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);
    try {
      const data = await apiFetch<TestConnectionResult>('/api/paypal/test-connection', { method: 'POST' });
      setTestResult(data);
      if (data.connected) {
        addToast({
          type: 'success',
          title: 'PayPal Sandbox Connected',
          message: `OAuth 2.0 handshake successful (${data.latencyMs}ms). Token active.`
        });
        fetchPayPalConfig();
      } else {
        addToast({
          type: 'warning',
          title: 'PayPal Not Connected',
          message: data.message || 'Credentials not configured in environment.'
        });
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        connected: false,
        message: err.message || 'Network error reaching test endpoint.'
      });
      addToast({
        type: 'error',
        title: 'Connection Test Failed',
        message: err.message || 'Failed to reach PayPal Sandbox.'
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPolicy || isSaving) return;
    setIsSaving(true);
    const saved = await updateOrganizationSettings({
      companyName: companyName.trim(),
      baseCurrency: currency,
      aiModel,
      aiConfidenceThreshold: Number(confidenceThreshold)
    });
    setIsSaving(false);
    if (saved) {
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all server-side demo data to baseline? This cannot be undone.')) return;
    await resetDemoData();
  };

  const approverAccounts = (authMode?.demoAccounts || []).filter(account =>
    ['CHIEF_FINANCIAL_OFFICER', 'FINANCE_CONTROLLER', 'SUPER_ADMIN'].includes(account.role)
  );

  const webhookUrl = `${window.location.origin}/api/webhooks/paypal`;

  return (
    <div className="p-8 space-y-7 max-w-5xl mx-auto">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-[#071426] tracking-tight">Financial Platform Settings</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure PayPal Sandbox REST API rails, deterministic governance policies, and Gemini AI reasoning parameters.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Section 1: Organization & Identity */}
        <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Building2 className="w-4 h-4 text-[#0066FF]" />
            <h3 className="text-sm font-bold text-[#071426]">Corporate Entity & Base Currency</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Company / Team Name</label>
              <input
                type="text"
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                disabled={!canEditPolicy}
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Base Financial Currency</label>
              <select
                value={currency}
                onChange={e => setCurrency(e.target.value)}
                disabled={!canEditPolicy}
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="USD">USD ($) - United States Dollar</option>
                <option value="EUR">EUR (€) - Euro</option>
                <option value="GBP">GBP (£) - British Pound</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Real PayPal Sandbox REST API Integration */}
        <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <CreditCard className="w-4 h-4 text-[#0066FF]" />
              <div>
                <h3 className="text-sm font-bold text-[#071426]">PayPal Sandbox REST API Integration</h3>
                <p className="text-xs text-slate-500">Autonomous purchasing card issuer & settlement rails</p>
              </div>
            </div>
            
            {paypalConfig?.isConfigured ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                SANDBOX REST API CONNECTED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                <Radio className="w-3 h-3 text-amber-600" />
                UNCONFIGURED (FAIL-SAFE HELD)
              </span>
            )}
          </div>

          {/* Connection Overview Banner */}
          {!paypalConfig?.isConfigured && (
            <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Zero-Trust Safeguard: Real PayPal Sandbox credentials are not currently configured in the environment.
                </p>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  The deterministic policy engine and approval queues remain fully operational. Auto-approved and human-approved transactions are held safely in <code className="bg-amber-100 px-1 py-0.2 rounded font-mono font-semibold">APPROVED</code> state rather than fabricating fake PayPal capture records.
                </p>
              </div>
            </div>
          )}

          {/* Status Parameters Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Sandbox Base REST Endpoint
              </span>
              <div className="font-mono text-slate-800 font-semibold text-[11px]">
                {paypalConfig?.baseUrl || 'https://api-m.sandbox.paypal.com'}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Client ID (Masked)
              </span>
              <div className="font-mono text-slate-800 font-semibold text-[11px] flex items-center justify-between">
                <span>{paypalConfig?.maskedClientId || 'None (Set PAYPAL_CLIENT_ID)'}</span>
                <Lock className="w-3 h-3 text-slate-400" />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Client Secret Status
              </span>
              <div className="font-mono text-slate-800 font-semibold text-[11px] flex items-center justify-between">
                <span>{paypalConfig?.clientSecretConfigured ? '•••••••••••••••• (Secure in server env)' : 'Missing (Set PAYPAL_CLIENT_SECRET)'}</span>
                <ShieldCheck className={`w-3.5 h-3.5 ${paypalConfig?.clientSecretConfigured ? 'text-emerald-600' : 'text-slate-400'}`} />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Webhook Verification ID
              </span>
              <div className="font-mono text-slate-800 font-semibold text-[11px] flex items-center justify-between">
                <span>{paypalConfig?.webhookConfigured ? 'Configured (Active Signature Validation)' : 'Not Set (Set PAYPAL_WEBHOOK_ID)'}</span>
                <CheckCircle2 className={`w-3.5 h-3.5 ${paypalConfig?.webhookConfigured ? 'text-emerald-600' : 'text-slate-400'}`} />
              </div>
            </div>
          </div>

          {/* Test Connection Controls */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testingConnection || !canApprove}
              className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors flex items-center gap-2 border border-slate-200 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testingConnection ? 'animate-spin text-[#0066FF]' : 'text-slate-600'}`} />
              <span>{testingConnection ? 'Testing OAuth Handshake...' : 'Test Sandbox Connection'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSetupGuide(prev => !prev)}
              className="text-xs font-semibold text-[#0066FF] hover:underline flex items-center gap-1"
            >
              <span>{showSetupGuide ? 'Hide Setup Instructions' : 'View Sandbox Setup Guide'}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          {/* Test Result Feedback Box */}
          {testResult && (
            <div className={`p-3.5 rounded-lg border text-xs ${
              testResult.connected ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}>
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold flex items-center gap-1.5">
                  {testResult.connected ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-amber-600" />}
                  {testResult.connected ? 'Live Handshake Succeeded' : 'Sandbox Unconfigured'}
                </span>
                {testResult.latencyMs && (
                  <span className="font-mono text-[10px] text-slate-500">Latency: {testResult.latencyMs}ms</span>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-700">{testResult.message}</p>
              {testResult.tokenExpiresIn && (
                <div className="mt-1 text-[10px] font-mono text-emerald-800">
                  Cached Bearer Token valid for {testResult.tokenExpiresIn}s
                </div>
              )}
            </div>
          )}

          {/* Setup Guide Accordion */}
          {showSetupGuide && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-3">
              <h4 className="font-bold text-[#071426]">PayPal Developer Sandbox Credentials Setup</h4>
              <ol className="list-decimal pl-4 space-y-2 text-slate-700 leading-relaxed text-[11px]">
                <li>
                  Sign into the <a href="https://developer.paypal.com/dashboard/applications/sandbox" target="_blank" rel="noopener noreferrer" className="text-[#0066FF] font-semibold underline">PayPal Developer Dashboard</a>.
                </li>
                <li>
                  Under <strong>Apps & Credentials</strong> &gt; <strong>Sandbox</strong>, click <strong>Create App</strong>. Name it <em>PayPilot Autonomous Spend</em>.
                </li>
                <li>
                  Copy your <strong>Client ID</strong> and <strong>Secret</strong> into your server environment variables:
                  <div className="mt-1 p-2 rounded bg-slate-900 text-slate-100 font-mono text-[10px] overflow-x-auto">
                    PAYPAL_CLIENT_ID="your_sandbox_client_id"<br/>
                    PAYPAL_CLIENT_SECRET="your_sandbox_secret"<br/>
                    PAYPAL_BASE_URL="https://api-m.sandbox.paypal.com"<br/>
                    PAYPAL_WEBHOOK_ID="your_webhook_id"
                  </div>
                </li>
                <li>
                  Configure a Webhook in PayPal pointing to your PayPilot server:
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={webhookUrl}
                      className="flex-1 font-mono text-[10px] px-2 py-1 bg-white border border-slate-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(webhookUrl);
                        addToast({ type: 'info', title: 'Copied', message: 'Webhook URL copied' });
                      }}
                      className="px-2 py-1 bg-slate-200 hover:bg-slate-300 rounded font-semibold text-[10px]"
                    >
                      Copy URL
                    </button>
                  </div>
                  <span className="text-[10px] text-slate-500 block mt-1">
                    Subscribe to events: <code>PAYMENT.CAPTURE.COMPLETED</code>, <code>PAYMENT.CAPTURE.DENIED</code>, <code>PAYMENT.CAPTURE.REFUNDED</code>.
                  </span>
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Section 3: Gemini AI Intelligence */}
        <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Sparkles className="w-4 h-4 text-[#0066FF]" />
            <div>
              <h3 className="text-sm font-bold text-[#071426]">Gemini AI Spend Intelligence Brain</h3>
              <p className="text-xs text-slate-500">Autonomous reasoning, fraud risk scoring, and policy parsing</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Reasoning Model</label>
              <select
                value={aiModel}
                onChange={e => setAiModel(e.target.value)}
                disabled={!canEditPolicy}
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="gemini-3.8-flash">Gemini 3.8 Flash (Server default)</option>
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (Ultra-low latency)</option>
                <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deep procurement audit reasoning)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Autonomous Confidence Threshold ({confidenceThreshold}%)
              </label>
              <input
                type="range"
                min="70"
                max="99"
                value={confidenceThreshold}
                onChange={e => setConfidenceThreshold(e.target.value)}
                disabled={!canEditPolicy}
                className="w-full accent-[#0066FF] mt-2 disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {/* Section 4: Authorized Finance Officers */}
        <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <Users className="w-4 h-4 text-[#0066FF]" />
            <div>
              <h3 className="text-sm font-bold text-[#071426]">Authorized Financial Controllers</h3>
              <p className="text-xs text-slate-500">Officers empowered to review out-of-policy AI requests</p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {(approverAccounts.length > 0
              ? approverAccounts
              : authUser
              ? [{ name: authUser.name, email: authUser.email, role: authUser.role }]
              : []
            ).map(account => (
              <div key={account.email || account.name} className="py-2.5 flex items-center justify-between">
                <div>
                  <strong className="text-slate-900 block">{account.name}</strong>
                  <span className="text-slate-500 text-[11px]">{account.email || 'Production API identity'}</span>
                </div>
                <span className="text-[10px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                  {account.role.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>
          {authMode?.mode === 'production' && (
            <p className="text-[11px] text-slate-500">
              Production identities are managed through PAYPILOT_API_TOKENS and are not editable from this screen.
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          {canManageKillSwitch ? (
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Demo Sandbox Data</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Only a CFO or Super Admin may reset demo data.</span>
          )}

          <button
            type="submit"
            disabled={!canEditPolicy || isSaving}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-[#0066FF]/20 disabled:opacity-50"
          >
            {savedSuccess ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isSaving ? 'Saving...' : savedSuccess ? 'Settings Saved!' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
