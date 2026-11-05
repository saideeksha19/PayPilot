import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ApprovalRequest } from '../../types';
import { 
  X, 
  CheckCircle2, 
  XCircle, 
  ShieldAlert, 
  AlertTriangle, 
  Sparkles, 
  CreditCard, 
  DollarSign,
  Clock
} from 'lucide-react';

interface ApprovalDetailModalProps {
  approval: ApprovalRequest | null;
  onClose: () => void;
}

export const ApprovalDetailModal: React.FC<ApprovalDetailModalProps> = ({ approval, onClose }) => {
  const { approveRequest, rejectRequest, canApprove } = useApp();
  const [notes, setNotes] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!approval) return null;

  const handleApprove = async () => {
    if (!canApprove) {
      setActionError('Your role is read-only for approvals.');
      return;
    }
    setActionError(null);
    setIsProcessing(true);
    const succeeded = await approveRequest(approval.id, notes);
    setIsProcessing(false);
    if (succeeded) onClose();
    else setActionError('The approval failed. Review the queue for the latest state before retrying.');
  };

  const handleReject = async () => {
    if (!canApprove) {
      setActionError('Your role is read-only for approvals.');
      return;
    }
    if (!notes.trim()) {
      setActionError('Please provide a reason for declining this purchase.');
      return;
    }
    setActionError(null);
    setIsProcessing(true);
    const succeeded = await rejectRequest(approval.id, notes);
    setIsProcessing(false);
    if (succeeded) onClose();
    else setActionError('The rejection failed. Review the queue for the latest state before retrying.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-xl w-full overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-[#071426]">Review Autonomous Spend Request</h2>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-mono">
                  {approval.urgency}
                </span>
              </div>
              <p className="text-xs text-slate-500">Submitted by {approval.agentName} · {approval.submittedAt}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Big Amount Card */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Total Requested Amount
              </span>
              <div className="text-2xl font-bold font-mono text-[#071426] tracking-tight mt-0.5">
                ${approval.amount.toFixed(2)} <span className="text-xs font-normal text-slate-500">USD</span>
              </div>
              <div className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                <span>Vendor: <strong className="text-[#071426]">{approval.vendor}</strong></span>
                <span>·</span>
                <span>Category: <strong className="text-[#071426]">{approval.category}</strong></span>
              </div>
            </div>

            {/* Risk Gauge */}
            <div className="text-right">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Gemini Risk Score
              </span>
              <div className="flex items-center justify-end gap-1.5 mt-0.5">
                <span className={`text-xl font-mono font-bold ${
                  approval.riskScore < 25 ? 'text-emerald-700' : approval.riskScore < 60 ? 'text-amber-700' : 'text-rose-700'
                }`}>
                  {approval.riskScore}
                </span>
                <span className="text-xs text-slate-400 font-mono">/ 100</span>
              </div>
              <span className="text-[10px] text-slate-500 block">
                {approval.riskScore < 25 ? 'Low Risk · Verified Vendor' : approval.riskScore < 60 ? 'Moderate · Threshold Breach' : 'High Anomaly'}
              </span>
            </div>
          </div>

          {/* Trigger & Justification */}
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                Escalation Trigger
              </label>
              <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900 leading-relaxed font-medium">
                {approval.triggerReason}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
                Agent Justification & Rationale
              </label>
              <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 leading-relaxed">
                "{approval.rationale}"
              </div>
            </div>
          </div>

          {/* Budget Impact & Policy Checks */}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">Monthly Budget Impact</span>
              <div className="text-sm font-mono font-bold text-[#071426]">{approval.monthlyBudgetImpactPct}%</div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
                <div 
                  className="h-full bg-[#0066FF] rounded-full" 
                  style={{ width: `${Math.min(100, approval.monthlyBudgetImpactPct)}%` }}
                />
              </div>
              <span className="text-[10px] text-slate-500 mt-1 block">Of agent monthly allocation</span>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">Payment Method</span>
              <div className="text-xs font-semibold text-[#071426] flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#0066FF]" />
                <span>PayPal Sandbox Virtual Card</span>
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5">Zero-liability fraud protected</p>
            </div>
          </div>

          {/* Officer Decision Note */}
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1.5">
              Finance Officer Review Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add verification notes or rejection justification for audit ledger..."
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900 resize-none"
            />
          </div>

          {actionError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {actionError}
            </div>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleReject}
              disabled={isProcessing || !canApprove}
              className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Decline Purchase</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApprove}
                disabled={isProcessing || !canApprove}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-sm shadow-[#0066FF]/20 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Authorize & Settle (${approval.amount.toFixed(2)})</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
