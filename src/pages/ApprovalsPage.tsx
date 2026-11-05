import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ApprovalRequest } from '../types';
import { 
  CheckSquare, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  AlertTriangle, 
  Sparkles, 
  CreditCard, 
  ChevronRight,
  ShieldCheck,
  Bot
} from 'lucide-react';

interface ApprovalsPageProps {
  onOpenApprovalModal: (approvalId: string) => void;
}

export const ApprovalsPage: React.FC<ApprovalsPageProps> = ({ onOpenApprovalModal }) => {
  const { approvals, approveRequest, rejectRequest, canApprove } = useApp();
  const [tab, setTab] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');

  const pendingApprovals = approvals.filter(a => a.status === 'PENDING');
  const approvedHistory = approvals.filter(a => a.status === 'APPROVED');
  const rejectedHistory = approvals.filter(a => a.status === 'REJECTED');

  const currentList = tab === 'PENDING' 
    ? pendingApprovals 
    : tab === 'APPROVED' 
    ? approvedHistory 
    : rejectedHistory;

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-[#071426] tracking-tight">Payment Approvals Queue</h2>
            {pendingApprovals.length > 0 && (
              <span className="text-xs bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full font-mono">
                {pendingApprovals.length} Action Needed
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Human-in-the-loop review for autonomous AI purchases exceeding single-transaction caps or policy thresholds.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
          <button
            onClick={() => setTab('PENDING')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              tab === 'PENDING'
                ? 'bg-white text-amber-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pending Review ({pendingApprovals.length})
          </button>
          <button
            onClick={() => setTab('APPROVED')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              tab === 'APPROVED'
                ? 'bg-white text-emerald-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Approved ({approvedHistory.length})
          </button>
          <button
            onClick={() => setTab('REJECTED')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              tab === 'REJECTED'
                ? 'bg-white text-rose-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Declined ({rejectedHistory.length})
          </button>
        </div>
      </div>

      {/* Zero State if empty */}
      {currentList.length === 0 ? (
        <div className="p-12 text-center rounded-xl bg-white border border-slate-200 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-[#071426]">
            {tab === 'PENDING' ? 'Approvals Queue Clean' : `No ${tab.toLowerCase()} transactions`}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {tab === 'PENDING'
              ? 'All AI agent purchases are currently within safe autonomous limits. New out-of-policy requests will automatically appear here.'
              : `Records of ${tab.toLowerCase()} requests will be logged here.`}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {currentList.map(appr => (
            <div
              key={appr.id}
              className="p-5 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between hover:border-slate-300 transition-all duration-200"
            >
              <div>
                {/* Header Strip */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#071426]">{appr.vendor}</span>
                      <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {appr.category}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Bot className="w-3.5 h-3.5 text-[#0066FF]" />
                      <strong>{appr.agentName}</strong> · {appr.submittedAt}
                    </span>
                  </div>

                  <div className="text-right">
                    <div className="text-lg font-mono font-bold text-[#071426]">
                      ${appr.amount.toFixed(2)}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">USD</span>
                  </div>
                </div>

                {/* Reason & Rationale */}
                <div className="py-3.5 space-y-2.5">
                  <div className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200/70 text-xs text-amber-900 leading-snug">
                    <span className="font-semibold block text-[11px] uppercase tracking-wider text-amber-800">
                      Escalation Trigger:
                    </span>
                    {appr.triggerReason}
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-1">
                      Agent Justification:
                    </span>
                    <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      "{appr.rationale}"
                    </p>
                  </div>
                </div>

                {/* Metrics Badges */}
                <div className="grid grid-cols-2 gap-2 text-xs py-1">
                  <div className="p-2 bg-slate-50 rounded border border-slate-100 flex items-center justify-between">
                    <span className="text-slate-500 text-[11px]">Risk Score:</span>
                    <span className={`font-mono font-bold ${
                      appr.riskScore < 25 ? 'text-emerald-700' : appr.riskScore < 60 ? 'text-amber-700' : 'text-rose-700'
                    }`}>
                      {appr.riskScore}/100
                    </span>
                  </div>

                  <div className="p-2 bg-slate-50 rounded border border-slate-100 flex items-center justify-between">
                    <span className="text-slate-500 text-[11px]">Budget Impact:</span>
                    <span className="font-mono font-bold text-[#071426]">{appr.monthlyBudgetImpactPct}%</span>
                  </div>
                </div>
              </div>

              {/* Actions Footer */}
              <div className="pt-4 mt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  onClick={() => onOpenApprovalModal(appr.id)}
                  className="text-xs text-slate-600 hover:text-slate-900 font-semibold underline flex items-center gap-1"
                >
                  Full Inspection <ChevronRight className="w-3.5 h-3.5" />
                </button>

                {tab === 'PENDING' ? (
                  canApprove ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => rejectRequest(appr.id, 'Declined during officer triage')}
                        className="px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                      <button
                        onClick={() => approveRequest(appr.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1 shadow-2xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Authorize</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-400 uppercase">
                      Reviewer access required
                    </span>
                  )
                ) : (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                    tab === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}>
                    {tab}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
