import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { X, SlidersHorizontal, ShieldCheck } from 'lucide-react';
import { SpendingPolicy } from '../../types';

interface CreatePolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreatePolicyModal: React.FC<CreatePolicyModalProps> = ({ isOpen, onClose }) => {
  const { createPolicy } = useApp();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Software & SaaS');
  const [maxPerTransaction, setMaxPerTransaction] = useState('500');
  const [monthlyBudgetLimit, setMonthlyBudgetLimit] = useState('6000');
  const [autonomousThreshold, setAutonomousThreshold] = useState('200');
  const [approvalType, setApprovalType] = useState<SpendingPolicy['approvalType']>('AUTO_UNDER_THRESHOLD');
  const [whitelistedVendors, setWhitelistedVendors] = useState('');
  const [blacklistedVendors, setBlacklistedVendors] = useState('');
  const [enforcementLevel, setEnforcementLevel] = useState<SpendingPolicy['enforcementLevel']>('STRICT_BLOCK');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;

    setIsSubmitting(true);
    const created = await createPolicy({
      name: name.trim(),
      category,
      maxPerTransaction: parseFloat(maxPerTransaction) || 500,
      monthlyBudgetLimit: parseFloat(monthlyBudgetLimit) || 6000,
      autonomousThreshold: parseFloat(autonomousThreshold) || 200,
      approvalType,
      whitelistedVendors: whitelistedVendors.split(',').map(s => s.trim()).filter(Boolean),
      blacklistedVendors: blacklistedVendors.split(',').map(s => s.trim()).filter(Boolean),
      enforcementLevel,
      description: description.trim() || `Corporate spending policy for ${category}`
    });
    setIsSubmitting(false);

    if (created) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EAF2FF] text-[#0066FF] flex items-center justify-center">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#071426]">Create Spending Policy Rule</h2>
              <p className="text-xs text-slate-500">Define autonomous transaction thresholds & escalation paths</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">Policy Rule Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g. AI Model Inference Daily Cap"
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Category</label>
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
                <option value="Freelancers & APIs">Freelancers & APIs</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Approval Workflow</label>
              <select
                value={approvalType}
                onChange={e => setApprovalType(e.target.value as any)}
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              >
                <option value="AUTO_UNDER_THRESHOLD">Auto Under Threshold</option>
                <option value="ALWAYS_REQUIRE_HUMAN">Always Require Human</option>
                <option value="MULTI_SIG_EXECUTIVE">2-Person Multi-Sig</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Auto Cap ($)</label>
              <input
                type="number"
                required
                value={autonomousThreshold}
                onChange={e => setAutonomousThreshold(e.target.value)}
                className="w-full text-xs font-mono font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Max/Tx ($)</label>
              <input
                type="number"
                required
                value={maxPerTransaction}
                onChange={e => setMaxPerTransaction(e.target.value)}
                className="w-full text-xs font-mono font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Monthly ($)</label>
              <input
                type="number"
                required
                value={monthlyBudgetLimit}
                onChange={e => setMonthlyBudgetLimit(e.target.value)}
                className="w-full text-xs font-mono font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Whitelisted Suppliers (comma separated)
            </label>
            <input
              type="text"
              value={whitelistedVendors}
              onChange={e => setWhitelistedVendors(e.target.value)}
              placeholder="e.g. OpenAI, Anthropic, AWS, GitHub"
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Blacklisted Merchants / Keywords
            </label>
            <input
              type="text"
              value={blacklistedVendors}
              onChange={e => setBlacklistedVendors(e.target.value)}
              placeholder="e.g. CryptoExchanges, Gambling, P2P"
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">Description & Objective</label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Explain the corporate governance requirement..."
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-[#0066FF]/20 disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Publishing...' : 'Publish Policy'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
