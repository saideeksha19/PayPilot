import React from 'react';
import { useApp } from '../context/AppContext';
import { 
  SlidersHorizontal, 
  Sparkles, 
  Plus, 
  ShieldCheck, 
  AlertOctagon, 
  Check, 
  Trash2,
  Lock
} from 'lucide-react';
import { SpendingPolicy } from '../types';

interface PoliciesPageProps {
  onOpenCreatePolicyModal: () => void;
  onOpenAIAssistantModal: () => void;
}

export const PoliciesPage: React.FC<PoliciesPageProps> = ({
  onOpenCreatePolicyModal,
  onOpenAIAssistantModal
}) => {
  const { policies, togglePolicyStatus, deletePolicy, canEditPolicy } = useApp();

  return (
    <div className="p-8 space-y-7 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#071426] tracking-tight">Spending Policies & Guardrails</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Executable rule sets defining autonomous spend limits, supplier whitelists, and escalation requirements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {canEditPolicy ? (
            <>
              <button
                onClick={onOpenAIAssistantModal}
                className="px-3.5 py-2 text-xs font-semibold text-[#0066FF] bg-[#EAF2FF] hover:bg-blue-100/70 rounded-lg transition-colors flex items-center gap-1.5 border border-[#0066FF]/20"
              >
                <Sparkles className="w-3.5 h-3.5 fill-current" />
                <span>AI Policy Compiler</span>
              </button>
              <button
                onClick={onOpenCreatePolicyModal}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shadow-[#0066FF]/20"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Rule</span>
              </button>
            </>
          ) : (
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Read-only policy access
            </span>
          )}
        </div>
      </div>

      {/* Policies List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {policies.map(policy => {
          const isActive = policy.status === 'ACTIVE';

          return (
            <div
              key={policy.id}
              className={`p-5 rounded-xl border bg-white shadow-xs flex flex-col justify-between transition-all duration-200 ${
                isActive ? 'border-slate-200' : 'border-slate-200 opacity-60'
              }`}
            >
              <div>
                {/* Title & Status */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#071426]">{policy.name}</h3>
                      <span className="text-[10px] font-semibold text-[#0066FF] bg-[#EAF2FF] px-2 py-0.5 rounded border border-[#0066FF]/20">
                        {policy.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">Created by {policy.createdBy} · Updated {policy.lastUpdated}</p>
                  </div>

                  <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                    isActive 
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200/60'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {policy.status}
                  </span>
                </div>

                {/* Description */}
                <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                  {policy.description}
                </p>

                {/* Financial Caps Matrix */}
                <div className="grid grid-cols-3 gap-2 mt-4 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 block">Autonomous Cap</span>
                    <span className="text-sm font-mono font-bold text-[#071426] mt-0.5 block">
                      ${policy.autonomousThreshold}
                    </span>
                    <span className="text-[9px] text-slate-400">Zero-review limit</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 block">Max / Tx</span>
                    <span className="text-sm font-mono font-bold text-[#071426] mt-0.5 block">
                      ${policy.maxPerTransaction}
                    </span>
                    <span className="text-[9px] text-slate-400">Single swipe ceiling</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 block">Monthly Cap</span>
                    <span className="text-sm font-mono font-bold text-[#071426] mt-0.5 block">
                      ${policy.monthlyBudgetLimit}
                    </span>
                    <span className="text-[9px] text-slate-400">Rolling window</span>
                  </div>
                </div>

                {/* Whitelist and Blacklist Details */}
                <div className="mt-3.5 space-y-2 text-xs">
                  {policy.whitelistedVendors.length > 0 && (
                    <div className="flex items-start gap-2">
                      <span className="text-[11px] text-slate-400 shrink-0 mt-0.5">Whitelisted:</span>
                      <div className="text-[11px] font-medium text-slate-700 flex flex-wrap gap-1">
                        {policy.whitelistedVendors.join(' · ')}
                      </div>
                    </div>
                  )}

                  {policy.blacklistedVendors.length > 0 && (
                    <div className="flex items-start gap-2">
                      <span className="text-[11px] text-rose-500 shrink-0 mt-0.5">Blacklisted:</span>
                      <div className="text-[11px] font-medium text-rose-700 flex flex-wrap gap-1">
                        {policy.blacklistedVendors.join(' · ')}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                    <span>Enforcement: <strong className="text-slate-800">{policy.enforcementLevel}</strong></span>
                    <span>Approval: <strong className="text-slate-800">{policy.approvalType}</strong></span>
                  </div>
                </div>
              </div>

              {/* Card Footer Actions */}
              {canEditPolicy && (
                <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between">
                  <button
                    onClick={() => deletePolicy(policy.id)}
                    className="text-xs text-rose-600 hover:text-rose-800 p-1 flex items-center gap-1 font-medium transition-colors"
                    title="Delete spending policy"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  <button
                    onClick={() => togglePolicyStatus(policy.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      isActive
                        ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    }`}
                  >
                    {isActive ? 'Disable Policy' : 'Activate Policy'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
