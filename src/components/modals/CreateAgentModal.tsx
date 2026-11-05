import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { X, Bot, Shield, Check } from 'lucide-react';

interface CreateAgentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreateAgentModal: React.FC<CreateAgentModalProps> = ({ isOpen, onClose }) => {
  const { createAgent } = useApp();

  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [monthlyBudget, setMonthlyBudget] = useState('5000');
  const [autonomousLimit, setAutonomousLimit] = useState('250');
  const [assignedCategory, setAssignedCategory] = useState('Software & SaaS');
  const [approvedVendors, setApprovedVendors] = useState('AWS, GitHub, OpenAI, Vercel');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;

    setIsSubmitting(true);
    const created = await createAgent({
      name: name.trim(),
      role: role.trim() || 'Procurement Agent',
      monthlyBudget: parseFloat(monthlyBudget) || 5000,
      autonomousLimit: parseFloat(autonomousLimit) || 250,
      assignedCategories: [assignedCategory],
      approvedVendors: approvedVendors.split(',').map(s => s.trim()).filter(Boolean),
      description: description.trim() || 'Autonomous purchasing agent operating under strict corporate spend policies.'
    });
    setIsSubmitting(false);

    if (created) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#EAF2FF] text-[#0066FF] flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#071426]">Deploy Autonomous AI Agent</h2>
              <p className="text-xs text-slate-500">Configure spend authority, virtual card caps, and policy boundaries</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Agent Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. DataPipelines Scout"
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Operational Role
              </label>
              <input
                type="text"
                value={role}
                onChange={e => setRole(e.target.value)}
                placeholder="e.g. ETL Compute Purchasing"
                className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Monthly Spend Cap ($) *
              </label>
              <input
                type="number"
                required
                min="100"
                step="50"
                value={monthlyBudget}
                onChange={e => setMonthlyBudget(e.target.value)}
                className="w-full text-xs font-mono font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">
                Autonomous Limit ($) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="25"
                value={autonomousLimit}
                onChange={e => setAutonomousLimit(e.target.value)}
                className="w-full text-xs font-mono font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Transactions above this route to human review</span>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Primary Spending Category
            </label>
            <select
              value={assignedCategory}
              onChange={e => setAssignedCategory(e.target.value)}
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
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Whitelisted Suppliers (comma separated)
            </label>
            <input
              type="text"
              value={approvedVendors}
              onChange={e => setApprovedVendors(e.target.value)}
              placeholder="e.g. AWS, GitHub, Cloudflare, Linear"
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Agent Procurement Mandate
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Define specific tasks, justification requirements, and purchase objectives..."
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
              <Shield className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Provisioning...' : 'Issue Agent Virtual Card'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
