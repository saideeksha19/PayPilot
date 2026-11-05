import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../lib/api';
import { X, Sparkles, Check, ArrowRight } from 'lucide-react';
import { SpendingPolicy } from '../../types';

interface AIPolicyAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AIPolicyAssistantModal: React.FC<AIPolicyAssistantModalProps> = ({ isOpen, onClose }) => {
  const { createPolicy, addToast } = useApp();

  const [promptText, setPromptText] = useState(
    'Never allow AI agents to spend more than $250 on cloud compute without manager signoff, and strictly block crypto or unverified hosting providers.'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [compiledPolicy, setCompiledPolicy] = useState<Partial<SpendingPolicy> | null>(null);

  if (!isOpen) return null;

  const quickPrompts = [
    'Allow dev agents to purchase APIs under $150 automatically, but require VP review above $500.',
    'Strictly mandate 2-person approval on all security tools over $1,000 and whitelist Snyk and 1Password.',
    'Limit autonomous marketing ad tests to $100 per day with strict blacklists for unverified ad networks.'
  ];

  const handleGenerate = async () => {
    if (!promptText.trim()) return;
    setIsGenerating(true);
    setCompiledPolicy(null);

    try {
      const json = await apiFetch<{ policy?: Partial<SpendingPolicy> }>('/api/ai/generate-policy', {
        method: 'POST',
        body: JSON.stringify({ instruction: promptText })
      });

      if (json.policy) {
        setCompiledPolicy(json.policy);
      }
    } catch (error: any) {
      addToast({
        type: 'error',
        title: 'Policy Generation Failed',
        message: error?.message || 'The server could not compile this policy.'
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApplyPolicy = async () => {
    if (!compiledPolicy || isApplying) return;
    setIsApplying(true);
    const created = await createPolicy(compiledPolicy);
    setIsApplying(false);
    if (created) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EAF2FF] text-[#0066FF] flex items-center justify-center">
              <Sparkles className="w-4 h-4 fill-current" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#071426]">AI Policy Compiler</h2>
              <p className="text-xs text-slate-500">Translate natural language governance into executable fintech guardrails</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Natural Language Spending Directive
            </label>
            <textarea
              rows={3}
              value={promptText}
              onChange={e => setPromptText(e.target.value)}
              placeholder="e.g. Allow design agents to buy fonts under $75, but block monthly recurring subscriptions..."
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 resize-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1.5">
              Example Directives
            </label>
            <div className="space-y-1">
              {quickPrompts.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPromptText(q)}
                  className="w-full text-left px-2.5 py-1.5 rounded text-[11px] text-slate-600 hover:bg-slate-50 hover:text-[#071426] transition-colors border border-transparent hover:border-slate-200 truncate"
                >
                  " {q} "
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={isGenerating || !promptText.trim()}
            className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isGenerating ? 'Compiling with Gemini AI...' : 'Compile into Executable Policy'}</span>
          </button>

          {/* Compiled Policy Result */}
          {compiledPolicy && (
            <div className="p-4 rounded-xl border border-blue-200 bg-[#EAF2FF]/50 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#071426] text-sm">{compiledPolicy.name}</span>
                <span className="font-semibold text-[#0066FF] bg-white px-2 py-0.5 rounded border border-blue-200 text-[11px]">
                  {compiledPolicy.category}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 py-1 text-slate-700">
                <div className="bg-white p-2 rounded border border-slate-100">
                  <span className="text-[10px] text-slate-400 block">Auto Cap</span>
                  <span className="font-mono font-semibold text-xs text-[#071426]">${compiledPolicy.autonomousThreshold}</span>
                </div>
                <div className="bg-white p-2 rounded border border-slate-100">
                  <span className="text-[10px] text-slate-400 block">Max / Tx</span>
                  <span className="font-mono font-semibold text-xs text-[#071426]">${compiledPolicy.maxPerTransaction}</span>
                </div>
                <div className="bg-white p-2 rounded border border-slate-100">
                  <span className="text-[10px] text-slate-400 block">Monthly Cap</span>
                  <span className="font-mono font-semibold text-xs text-[#071426]">${compiledPolicy.monthlyBudgetLimit}</span>
                </div>
              </div>

              <div className="text-[11px] text-slate-600 leading-snug">
                <strong>Enforcement:</strong> {compiledPolicy.enforcementLevel} · <strong>Vendors:</strong>{' '}
                {compiledPolicy.whitelistedVendors?.slice(0, 4).join(', ') || 'General Whitelist'}
              </div>

              <button
                type="button"
                onClick={handleApplyPolicy}
                disabled={isApplying}
                className="w-full mt-2 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#0B1F3A] rounded-lg transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isApplying ? 'Publishing...' : 'Publish this Policy to Agents'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
