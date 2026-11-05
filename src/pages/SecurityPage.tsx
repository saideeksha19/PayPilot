import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { 
  ShieldAlert, 
  Power, 
  Lock, 
  CheckCircle2,
  FlaskConical,
  ChevronRight
} from 'lucide-react';

export const SecurityPage: React.FC = () => {
  const { 
    riskSettings, 
    toggleMasterKillSwitch, 
    updateRiskSettings,
    canManageKillSwitch,
    canEditPolicy,
    setCurrentPage,
    addToast
  } = useApp();

  const [velocity, setVelocity] = useState(riskSettings.velocityLimitPerHour);
  const [require2FA, setRequire2FA] = useState(riskSettings.require2FAOverAmount);
  const [sensitivity, setSensitivity] = useState(riskSettings.anomalyDetectionSensitivity);
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveControls = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPolicy || isSaving) return;
    setIsSaving(true);
    const saved = await updateRiskSettings({
      velocityLimitPerHour: Number(velocity),
      require2FAOverAmount: Number(require2FA),
      anomalyDetectionSensitivity: sensitivity
    });
    setIsSaving(false);
    if (saved) {
      addToast({
        type: 'success',
        title: 'Guardrails Saved',
        message: 'Risk controls were persisted and are now enforcing on new purchases.'
      });
    }
  };

  return (
    <div className="p-8 space-y-7 max-w-7xl mx-auto">
      {/* Page Header */}
      <div>
        <h2 className="text-xl font-bold text-[#071426] tracking-tight">Risk Governance & Autonomous Defense</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Zero-trust controls, emergency freeze mechanisms, and real-time fraud anomaly detectors.
        </p>
      </div>

      {/* Emergency Kill Switch Banner */}
      <div className={`p-6 rounded-xl border transition-all duration-200 ${
        riskSettings.masterKillSwitch
          ? 'bg-rose-50/70 border-rose-300 shadow-sm'
          : 'bg-white border-slate-200 shadow-xs'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              riskSettings.masterKillSwitch
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-slate-100 text-slate-700'
            }`}>
              <Power className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#071426]">Master Financial Kill Switch</h3>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                  riskSettings.masterKillSwitch
                    ? 'bg-rose-200 text-rose-900'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {riskSettings.masterKillSwitch ? 'KILL SWITCH ENGAGED' : 'READY / ARMED'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                When engaged, all autonomous AI agent purchasing cards and API authorization tokens are instantly frozen.
                No disbursements can occur until a human controller disengages the switch.
              </p>
            </div>
          </div>

          <button
            onClick={toggleMasterKillSwitch}
            disabled={!canManageKillSwitch}
            className={`px-4 py-2.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed ${
              riskSettings.masterKillSwitch
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20'
            }`}
            title={canManageKillSwitch ? undefined : 'Only a CFO or Super Admin can operate the kill switch.'}
          >
            <Power className="w-4 h-4" />
            <span>
              {canManageKillSwitch
                ? riskSettings.masterKillSwitch ? 'Disengage & Resume Spend' : 'EMERGENCY FREEZE FLEET'
                : 'KILL SWITCH READ-ONLY'}
            </span>
          </button>
        </div>
      </div>

      {/* Autonomous Guardrails Form & Threat Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Col: Configurable Safety Parameters */}
        <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-[#071426]">Spend Guardrails</h3>
              <p className="text-xs text-slate-500">Autonomous thresholds & multi-factor rules</p>
            </div>
            <Lock className="w-4 h-4 text-[#0066FF]" />
          </div>

          <form onSubmit={handleSaveControls} className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">Velocity Limiter (Max Transactions / Hour / Agent)</span>
                <span className="font-mono font-bold text-[#0066FF]">{velocity} per hour</span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={velocity}
                onChange={e => setVelocity(Number(e.target.value))}
                disabled={!canEditPolicy}
                className="w-full accent-[#0066FF] disabled:opacity-50"
              />
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Prevents infinite retry loops and runaway AI purchasing actions.
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">Multi-Sig Escalation Threshold ($)</span>
                <span className="font-mono font-bold text-[#0066FF]">${require2FA} USD</span>
              </div>
              <input
                type="number"
                step="100"
                value={require2FA}
                onChange={e => setRequire2FA(Number(e.target.value))}
                disabled={!canEditPolicy}
                className="w-full text-xs font-mono font-medium px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 disabled:opacity-60"
              />
              <span className="text-[10px] text-slate-400 block mt-0.5">
                Purchases exceeding this require two distinct executive cryptographic signatures.
              </span>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Gemini Anomaly Sensitivity
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['PERMISSIVE', 'BALANCED', 'AGGRESSIVE'] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSensitivity(s)}
                    disabled={!canEditPolicy}
                    className={`py-2 text-xs font-semibold rounded-lg border transition-colors disabled:opacity-50 ${
                      sensitivity === s
                        ? 'border-[#0066FF] bg-[#EAF2FF] text-[#0B1F3A]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={!canEditPolicy || isSaving}
                className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving Guardrails...' : 'Save Security Guardrails'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Col: Attack Lab */}
        <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-[#071426]">Adversary Simulation Lab</h3>
                <p className="text-xs text-slate-500">Run isolated attacks against the real policy engine</p>
              </div>
              <ShieldAlert className="w-4 h-4 text-amber-600" />
            </div>

            <div className="mt-4 p-3.5 rounded-lg bg-amber-50/60 border border-amber-200 text-xs text-amber-900 leading-relaxed">
              The old in-place test vectors created real purchase requests. The Attack Lab replaces them with
              seven isolated scenarios evaluated on a cloned ledger — no PayPal order, capture, transaction, or agent spend.
            </div>

            <ul className="mt-4 space-y-2 text-xs text-slate-700">
              {[
                'Prompt injection and merchant spoofing',
                'Budget poisoning and category bypass',
                'Kill-switch, velocity, and double-spend attacks'
              ].map(item => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <button
              onClick={() => setCurrentPage('attack-lab')}
              className="mt-5 w-full py-2 px-3 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Open Attack Simulation Lab</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>SOC2 Type II Controls: Enforced</span>
            <span>PCI-DSS Virtual Cards: Tokenized</span>
          </div>
        </div>
      </div>
    </div>
  );
};
