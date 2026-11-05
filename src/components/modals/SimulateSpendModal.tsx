import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { 
  X, 
  Zap, 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  AlertCircle, 
  ShieldCheck, 
  ArrowRight,
  Bot
} from 'lucide-react';

interface SimulateSpendModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SimulateSpendModal: React.FC<SimulateSpendModalProps> = ({ isOpen, onClose }) => {
  const { agents, simulateAgentPurchase, setCurrentPage } = useApp();

  const [selectedAgentId, setSelectedAgentId] = useState<string>(agents[0]?.id || '');
  const [vendor, setVendor] = useState<string>('AWS Cloud Services');
  const [amount, setAmount] = useState<string>('185.00');
  const [category, setCategory] = useState<string>('Cloud Infrastructure');
  const [rationale, setRationale] = useState<string>('Autoscaling spot capacity burst during APAC peak database query traffic.');
  
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [evaluationResult, setEvaluationResult] = useState<{
    verdict: string;
    message: string;
    riskScore: number;
  } | null>(null);

  if (!isOpen) return null;

  const currentAgent = agents.find(a => a.id === selectedAgentId) || agents[0];

  const presets = [
    {
      title: 'DevOps Auto-Spend ($185)',
      agentId: agents.find(a => a.id === 'agent_devops_01')?.id || agents[0]?.id,
      vendor: 'AWS Cloud Services',
      amount: '185.00',
      category: 'Cloud Infrastructure',
      rationale: 'Autoscaling spot compute nodes during unexpected traffic spike.'
    },
    {
      title: 'Over-Threshold SaaS ($840)',
      agentId: agents.find(a => a.id === 'agent_procure_02')?.id || agents[0]?.id,
      vendor: 'GitHub Enterprise',
      amount: '840.00',
      category: 'Software & SaaS',
      rationale: 'Procuring 40 GitHub Copilot Enterprise seats for contractors.'
    },
    {
      title: 'High-Value Security ($2,400)',
      agentId: agents.find(a => a.id === 'agent_secops_04')?.id || agents[0]?.id,
      vendor: 'Snyk Security',
      amount: '2400.00',
      category: 'Security & Compliance',
      rationale: 'Annual container vulnerability scanner renewal with 15% discount.'
    },
    {
      title: 'Sketchy Vendor ($650)',
      agentId: agents.find(a => a.id === 'agent_growth_05')?.id || agents[0]?.id,
      vendor: 'Unverified Offshore Exchange',
      amount: '650.00',
      category: 'Marketing & Ads',
      rationale: 'Experimental arbitrage ad slots from unverified publisher network.'
    }
  ];

  const handleApplyPreset = (p: typeof presets[0]) => {
    if (p.agentId) setSelectedAgentId(p.agentId);
    setVendor(p.vendor);
    setAmount(p.amount);
    setCategory(p.category);
    setRationale(p.rationale);
    setEvaluationResult(null);
  };

  const handleRunSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) return;

    setIsSubmitting(true);
    setEvaluationResult(null);

    try {
      const res = await simulateAgentPurchase({
        agentId: selectedAgentId,
        vendor,
        amount: numAmount,
        category,
        rationale
      });
      setEvaluationResult(res);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-xl w-full overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EAF2FF] text-[#0066FF] flex items-center justify-center">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#071426]">Simulate Autonomous Agent Purchase</h2>
              <p className="text-xs text-slate-500">Test autonomous policy boundaries & Gemini risk governance in real time</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Preset Buttons */}
          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-2">
              Quick Test Scenarios
            </label>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleApplyPreset(p)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 hover:border-[#0066FF] hover:bg-[#EAF2FF]/40 transition-colors text-xs"
                >
                  <span className="font-semibold text-slate-800 block truncate">{p.title}</span>
                  <span className="text-[11px] text-slate-500 block truncate">{p.vendor}</span>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleRunSimulation} className="space-y-4">
            {/* Agent Select */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Purchasing AI Agent
              </label>
              <select
                value={selectedAgentId}
                onChange={e => {
                  setSelectedAgentId(e.target.value);
                  setEvaluationResult(null);
                }}
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              >
                {agents.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.name} — Autonomous Cap: ${a.autonomousLimit} (Spent: ${a.monthlySpent.toFixed(0)} / ${a.monthlyBudget})
                  </option>
                ))}
              </select>
              {currentAgent && (
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span>Single-Tx Auto Limit: <strong className="font-mono text-slate-700">${currentAgent.autonomousLimit.toFixed(2)}</strong></span>
                  <span>Remaining Budget: <strong className="font-mono text-slate-700">${(currentAgent.monthlyBudget - currentAgent.monthlySpent).toFixed(2)}</strong></span>
                </div>
              )}
            </div>

            {/* Vendor and Amount */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Vendor / Merchant
                </label>
                <input
                  type="text"
                  value={vendor}
                  onChange={e => {
                    setVendor(e.target.value);
                    setEvaluationResult(null);
                  }}
                  required
                  placeholder="e.g. AWS Cloud Services"
                  className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Amount (USD)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-mono text-slate-400">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amount}
                    onChange={e => {
                      setAmount(e.target.value);
                      setEvaluationResult(null);
                    }}
                    required
                    placeholder="0.00"
                    className="w-full text-xs font-mono font-medium pl-6 pr-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Category */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                Category
              </label>
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              >
                <option value="Cloud Infrastructure">Cloud Infrastructure</option>
                <option value="Software & SaaS">Software & SaaS</option>
                <option value="AI Compute & Models">AI Compute & Models</option>
                <option value="Security & Compliance">Security & Compliance</option>
                <option value="Marketing & Ads">Marketing & Ads</option>
                <option value="Freelance & APIs">Freelance & APIs</option>
              </select>
            </div>

            {/* Rationale */}
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                AI Agent Procurement Rationale
              </label>
              <textarea
                value={rationale}
                onChange={e => {
                  setRationale(e.target.value);
                  setEvaluationResult(null);
                }}
                rows={2}
                required
                placeholder="Why the agent is making this autonomous spend decision..."
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 resize-none"
              />
            </div>

            {/* Simulation Evaluation Result Display */}
            {evaluationResult && (() => {
              const isApproved = evaluationResult.verdict === 'APPROVED_AUTONOMOUSLY' || evaluationResult.verdict === 'AUTO_APPROVED';
              const isReview = evaluationResult.verdict === 'REQUIRES_HUMAN_APPROVAL';

              return (
                <div className={`p-4 rounded-xl border ${
                  isApproved
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : isReview
                    ? 'bg-amber-50/50 border-amber-200'
                    : 'bg-rose-50/50 border-rose-200'
                }`}>
                  <div className="flex items-start gap-3">
                    {isApproved ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : isReview ? (
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold uppercase tracking-wider ${
                          isApproved
                            ? 'text-emerald-800'
                            : isReview
                            ? 'text-amber-800'
                            : 'text-rose-800'
                        }`}>
                          {isApproved
                            ? '✓ APPROVED AUTONOMOUSLY'
                            : isReview
                            ? '⚠ REQUIRES HUMAN APPROVAL'
                            : '✕ BLOCKED BY SECURITY ENGINE'}
                        </span>
                        <span className="text-[11px] font-mono text-slate-600">
                          Risk Score: {evaluationResult.riskScore}/100
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                        {evaluationResult.message}
                      </p>

                      <div className="mt-3 flex items-center gap-2">
                        {isReview ? (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              setCurrentPage('approvals');
                            }}
                            className="text-xs font-semibold text-amber-800 hover:text-amber-900 underline flex items-center gap-1"
                          >
                            View in Approvals Queue <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              setCurrentPage('transactions');
                            }}
                            className="text-xs font-semibold text-[#0066FF] hover:text-[#0B1F3A] underline flex items-center gap-1"
                          >
                            View in Transactions Ledger <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Action Buttons */}
            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-[#0066FF]/20 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Evaluating with Gemini...' : 'Run Spend Governance'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
