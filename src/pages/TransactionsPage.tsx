import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { Transaction, TransactionStatus } from '../types';
import { 
  Search, 
  Filter, 
  Download, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ChevronRight, 
  Zap,
  ArrowUpDown,
  CreditCard,
  X,
  RotateCcw,
  ChevronLeft
} from 'lucide-react';

interface TransactionsPageProps {
  onOpenSimulateModal: () => void;
  onOpenApprovalModal: (txId: string) => void;
}

export const TransactionsPage: React.FC<TransactionsPageProps> = ({
  onOpenSimulateModal,
  onOpenApprovalModal
}) => {
  const { transactions, exportTransactionsCSV, refundTransaction, canApprove } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TransactionStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [page, setPage] = useState(1);
  const [refundReason, setRefundReason] = useState('');
  const [isRefunding, setIsRefunding] = useState(false);
  const pageSize = 8;

  // Categories list
  const categories = useMemo(() => {
    const set = new Set(transactions.map(t => t.category));
    return ['ALL', ...Array.from(set)];
  }, [transactions]);

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      const matchesSearch = 
        tx.vendor.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.agentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.referenceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        tx.rationale.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'ALL' || tx.status === statusFilter;
      const matchesCategory = categoryFilter === 'ALL' || tx.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [transactions, searchQuery, statusFilter, categoryFilter]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedTransactions = filteredTransactions.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );
  const canRefundSelected = Boolean(
    selectedTx &&
    canApprove &&
    selectedTx.paymentState === 'CAPTURED' &&
    selectedTx.paypalCaptureId &&
    !selectedTx.refundedAt
  );

  const handleRefund = async () => {
    if (!selectedTx || !canRefundSelected || !refundReason.trim() || isRefunding) return;
    setIsRefunding(true);
    const refunded = await refundTransaction(selectedTx.id, refundReason.trim());
    setIsRefunding(false);
    if (refunded) {
      setSelectedTx(null);
      setRefundReason('');
    }
  };

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#071426] tracking-tight">Financial Transactions Ledger</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable log of autonomous disbursements, human-reviewed payments, and policy-blocked attempts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={exportTransactionsCSV}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>
          {canApprove && (
            <button
              onClick={onOpenSimulateModal}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shadow-[#0066FF]/20"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>Simulate Transaction</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search by vendor, agent, reference number, or justification..."
            className="w-full text-xs font-medium pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
          />
        </div>

        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-white text-[#071426] font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({transactions.length})
          </button>
          <button
            onClick={() => setStatusFilter('COMPLETED')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              statusFilter === 'COMPLETED'
                ? 'bg-white text-emerald-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Completed ({transactions.filter(t => t.status === 'COMPLETED').length})
          </button>
          <button
            onClick={() => setStatusFilter('APPROVED_NOT_SETTLED')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              statusFilter === 'APPROVED_NOT_SETTLED'
                ? 'bg-white text-blue-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Not Settled ({transactions.filter(t => t.status === 'APPROVED_NOT_SETTLED').length})
          </button>
          <button
            onClick={() => setStatusFilter('PENDING_APPROVAL')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              statusFilter === 'PENDING_APPROVAL'
                ? 'bg-white text-amber-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pending Review ({transactions.filter(t => t.status === 'PENDING_APPROVAL').length})
          </button>
          <button
            onClick={() => setStatusFilter('REFUNDED')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              statusFilter === 'REFUNDED'
                ? 'bg-white text-slate-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Refunded ({transactions.filter(t => t.status === 'REFUNDED').length})
          </button>
          <button
            onClick={() => setStatusFilter('BLOCKED')}
            className={`px-3 py-1.5 rounded-md transition-colors ${
              statusFilter === 'BLOCKED'
                ? 'bg-white text-rose-800 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Blocked ({transactions.filter(t => t.status === 'BLOCKED').length})
          </button>
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Category:</span>
          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            className="text-xs font-medium px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0066FF] text-slate-900"
          >
            {categories.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold text-[10px] border-b border-slate-100">
              <tr>
                <th className="py-3 px-5">Ref Number</th>
                <th className="py-3 px-4">AI Agent</th>
                <th className="py-3 px-4">Merchant / Vendor</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Governance Status</th>
                <th className="py-3 px-4">Risk</th>
                <th className="py-3 px-5 text-right">Timestamp</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400 text-xs">
                    No transactions match the selected filters.
                  </td>
                </tr>
              ) : (
                pagedTransactions.map(tx => (
                  <tr 
                    key={tx.id} 
                    onClick={() => setSelectedTx(tx)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-5">
                      <span className="font-mono font-medium text-[#071426] block group-hover:text-[#0066FF]">
                        {tx.referenceNumber}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">{tx.txHash}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-slate-900 block truncate max-w-[150px]">
                        {tx.agentName}
                      </span>
                      <span className="text-[10px] text-slate-500">{tx.agentRole}</span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {tx.vendor}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {tx.category}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="font-mono font-bold text-[#071426] text-sm">
                        ${tx.amount.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400 block font-mono">USD</span>
                    </td>
                    <td className="py-3.5 px-4">
                      {tx.paymentState === 'REFUNDED' || tx.status === 'REFUNDED' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/70">
                          <RotateCcw className="w-3 h-3" /> PayPal Refunded
                        </span>
                      ) : tx.paymentState === 'CAPTURED' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/50">
                          <CheckCircle2 className="w-3 h-3 text-[#0066FF]" /> PayPal Captured
                        </span>
                      ) : tx.status === 'APPROVED_NOT_SETTLED' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200/50" title={tx.settlementWarning}>
                          <Clock className="w-3 h-3" /> Approved / Not Settled
                        </span>
                      ) : tx.status === 'COMPLETED' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/50">
                          <CheckCircle2 className="w-3 h-3" /> Completed
                        </span>
                      ) : tx.paymentState === 'PENDING_APPROVAL' || tx.status === 'PENDING_APPROVAL' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200/50">
                          <Clock className="w-3 h-3" /> Pending Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200/50">
                          <AlertCircle className="w-3 h-3" /> Blocked
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px]">
                      <span className={tx.riskScore < 20 ? 'text-emerald-700 font-semibold' : tx.riskScore < 50 ? 'text-amber-700 font-semibold' : 'text-rose-700 font-bold'}>
                        {tx.riskScore}/100
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {tx.timestamp}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (tx.status === 'PENDING_APPROVAL') {
                            onOpenApprovalModal(tx.id);
                          } else {
                            setSelectedTx(tx);
                          }
                        }}
                        className="text-xs text-[#0066FF] font-semibold hover:underline"
                      >
                        {tx.status === 'PENDING_APPROVAL' ? 'Review' : 'Details'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Showing {filteredTransactions.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}
            {'-'}
            {Math.min(currentPage * pageSize, filteredTransactions.length)} of {filteredTransactions.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage <= 1}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1 font-semibold"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="font-mono">Page {currentPage} / {totalPages}</span>
            <button
              onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage >= totalPages}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1 font-semibold"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Transaction Detail Drawer / Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#071426]">Transaction Details</h3>
                <p className="text-xs font-mono text-slate-500">{selectedTx.referenceNumber}</p>
              </div>
              <button 
                onClick={() => setSelectedTx(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block">Total Amount</span>
                  <div className="text-2xl font-mono font-bold text-[#071426] mt-0.5">
                    ${selectedTx.amount.toFixed(2)} <span className="text-xs font-sans font-normal text-slate-500">USD</span>
                  </div>
                  <span className="text-[11px] text-slate-500">Merchant: <strong>{selectedTx.vendor}</strong></span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block">Payment State</span>
                  <span className={`inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded ${
                    selectedTx.paymentState === 'REFUNDED' || selectedTx.status === 'REFUNDED'
                      ? 'bg-slate-200 text-slate-800'
                      : selectedTx.paymentState === 'CAPTURED' || selectedTx.status === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedTx.paymentState === 'PENDING_APPROVAL'
                      ? 'bg-amber-100 text-amber-800'
                      : selectedTx.paymentState === 'APPROVED' || selectedTx.status === 'APPROVED_NOT_SETTLED'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}>
                    {selectedTx.status === 'APPROVED_NOT_SETTLED' ? 'APPROVED / NOT SETTLED' : (selectedTx.paymentState || selectedTx.status)}
                  </span>
                </div>
              </div>

              {/* PayPal Sandbox Rails Card */}
              <div className="p-3 bg-blue-50/50 rounded-lg border border-blue-100 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#0066FF] flex items-center gap-1">
                    <CreditCard className="w-3 h-3" /> PayPal Sandbox Settlement Rails
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    {selectedTx.isRealPayPalSettlement ? 'LIVE REST API' : 'SIMULATED / HELD'}
                  </span>
                </div>
                {selectedTx.paypalOrderId && (
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-500">PayPal Order ID:</span>
                    <span className="text-slate-900 font-semibold">{selectedTx.paypalOrderId}</span>
                  </div>
                )}
                {selectedTx.paypalCaptureId && (
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-500">PayPal Capture ID:</span>
                    <span className="text-emerald-700 font-semibold">{selectedTx.paypalCaptureId}</span>
                  </div>
                )}
                {(selectedTx.settlementWarning || selectedTx.settlementNotice) && (
                  <p className="text-[10px] text-amber-700 mt-1">
                    {selectedTx.settlementWarning || selectedTx.settlementNotice}
                  </p>
                )}
              </div>

              {selectedTx.refundedAt && (
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1 text-[11px]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <RotateCcw className="w-3 h-3" /> Refund Reconciled
                  </span>
                  <div className="flex justify-between font-mono">
                    <span className="text-slate-500">Refund ID:</span>
                    <span className="text-slate-900 font-semibold">{selectedTx.refundId || 'n/a'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Amount:</span>
                    <span className="font-mono font-semibold">${(selectedTx.refundAmount ?? selectedTx.amount).toFixed(2)}</span>
                  </div>
                  {selectedTx.refundReason && (
                    <p className="text-slate-600">Reason: {selectedTx.refundReason}</p>
                  )}
                  <p className="text-[10px] text-slate-400">Reconciled at {new Date(selectedTx.refundedAt).toLocaleString()}</p>
                </div>
              )}

              {canRefundSelected && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/50 space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1">
                    <RotateCcw className="w-3 h-3" /> Issue PayPal Sandbox Refund
                  </span>
                  <input
                    type="text"
                    value={refundReason}
                    onChange={e => setRefundReason(e.target.value)}
                    placeholder="Required refund reason for the audit trail"
                    maxLength={240}
                    className="w-full text-xs px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg focus:outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-amber-800">
                      Reverses the agent's captured spend exactly once.
                    </span>
                    <button
                      onClick={handleRefund}
                      disabled={!refundReason.trim() || isRefunding}
                      className="px-3 py-1.5 text-[11px] font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg disabled:opacity-50"
                    >
                      {isRefunding ? 'Refunding...' : 'Refund via PayPal'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <span className="font-semibold text-slate-700 block mb-1">Agent Justification:</span>
                <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
                  "{selectedTx.rationale}"
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Purchasing Agent</span>
                  <strong className="text-slate-800 text-xs block mt-0.5">{selectedTx.agentName}</strong>
                  <span className="text-slate-500 text-[10px]">{selectedTx.agentRole}</span>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Payment Instrument</span>
                  <strong className="text-slate-800 text-xs flex items-center gap-1 mt-0.5">
                    <CreditCard className="w-3.5 h-3.5 text-[#0066FF]" />
                    PayPal Sandbox •••• {selectedTx.cardLast4}
                  </strong>
                  <span className="text-slate-500 text-[10px]">Zero-Trust Tokenized</span>
                </div>
              </div>

              {selectedTx.lineItems && selectedTx.lineItems.length > 0 && (
                <div>
                  <span className="font-semibold text-slate-700 block mb-1.5">Line Items</span>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
                    {selectedTx.lineItems.map((item, idx) => (
                      <div key={idx} className="p-2.5 flex items-center justify-between">
                        <span className="text-slate-700 truncate max-w-[280px]">{item.description}</span>
                        <span className="font-mono font-semibold text-slate-900">${(item.qty * item.unitPrice).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 text-[11px] text-slate-400 font-mono flex items-center justify-between border-t border-slate-100">
                <span>Tx Hash: {selectedTx.txHash}</span>
                <span>{selectedTx.timestamp}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
