import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  FileCheck2,
  ScanLine,
  ShieldCheck,
  Wallet,
  Zap
} from 'lucide-react';

interface DashboardPageProps {
  onOpenSimulateModal: () => void;
  onOpenApprovalModal: (txId: string) => void;
}

const statusStyles: Record<string, { label: string; className: string }> = {
  COMPLETED: { label: 'Completed', className: 'border-emerald-200/70 bg-emerald-50 text-emerald-700' },
  APPROVED_NOT_SETTLED: { label: 'Approved / unsettled', className: 'border-[#0066FF]/15 bg-[#EAF2FF] text-[#0066FF]' },
  PENDING_APPROVAL: { label: 'Pending review', className: 'border-amber-200/70 bg-amber-50 text-amber-700' },
  REFUNDED: { label: 'Refunded', className: 'border-[#071426]/10 bg-[#F5F8FC] text-[#071426]/55' },
  BLOCKED: { label: 'Blocked', className: 'border-rose-200/70 bg-rose-50 text-rose-700' }
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenSimulateModal,
  onOpenApprovalModal
}) => {
  const {
    metrics,
    transactions,
    agents,
    approvals,
    auditLogs,
    setCurrentPage,
    riskSettings,
    canApprove,
    authUser
  } = useApp();

  const [chartTimeframe, setChartTimeframe] = useState<'30D' | '14D' | '7D'>('30D');
  const [chartCategory, setChartCategory] = useState<string>('ALL');

  const categories = Array.from(new Set(transactions.map(t => t.category))).sort();
  const spendTransactions = transactions.filter(t =>
    (t.status === 'COMPLETED' || t.status === 'APPROVED_NOT_SETTLED') &&
    (chartCategory === 'ALL' || t.category === chartCategory)
  );
  const parsedTransactions = spendTransactions
    .map(t => ({ ...t, parsedDate: new Date(t.timestamp.replace(' ', 'T')) }))
    .filter(t => !Number.isNaN(t.parsedDate.getTime()));
  const latestDate = parsedTransactions.reduce(
    (latest, t) => (t.parsedDate > latest ? t.parsedDate : latest),
    new Date(0)
  );
  const anchorDate = latestDate.getTime() > 0 ? latestDate : new Date();
  const timeframeDays = chartTimeframe === '30D' ? 30 : chartTimeframe === '14D' ? 14 : 7;
  const bucketCount = chartTimeframe === '30D' ? 10 : 7;
  const dayMs = 24 * 60 * 60 * 1000;
  const rangeStart = new Date(anchorDate.getTime() - (timeframeDays - 1) * dayMs);
  rangeStart.setHours(0, 0, 0, 0);
  const bucketSpan = timeframeDays / bucketCount;

  const chartData = Array.from({ length: bucketCount }, (_, index) => {
    const bucketStart = new Date(rangeStart.getTime() + index * bucketSpan * dayMs);
    const bucketEnd = new Date(rangeStart.getTime() + (index + 1) * bucketSpan * dayMs);
    const inBucket = parsedTransactions.filter(t =>
      t.parsedDate >= bucketStart && t.parsedDate < bucketEnd
    );
    return {
      day: bucketStart.toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
      amount: inBucket.reduce((sum, t) => sum + t.amount, 0),
      auto: inBucket
        .filter(t => t.decision === 'APPROVED_AUTONOMOUSLY')
        .reduce((sum, t) => sum + t.amount, 0)
    };
  });

  const maxChartVal = Math.max(1, ...chartData.map(d => d.amount));
  const utilizationPct = metrics.totalBudgetMonth > 0
    ? Math.round((metrics.totalSpendingMonth / metrics.totalBudgetMonth) * 100)
    : 0;

  const recentTransactions = transactions.slice(0, 6);
  const pendingApprovals = approvals.filter(a => a.status === 'PENDING').slice(0, 4);
  const blockedCount = transactions.filter(t => t.status === 'BLOCKED' || t.decision === 'BLOCKED').length;
  const settledCount = transactions.filter(t => t.status === 'COMPLETED' || t.status === 'REFUNDED').length;
  const criticalAuditCount = auditLogs.filter(log => log.severity === 'CRITICAL' || log.severity === 'WARNING').length;
  const firstName = authUser?.name.split(' ')[0] || 'Operator';

  const kpis = [
    {
      label: 'Spend this month',
      value: `$${metrics.totalSpendingMonth.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      meta: `${utilizationPct}% of $${(metrics.totalBudgetMonth / 1000).toFixed(0)}k budget`,
      icon: DollarSign,
      accent: 'text-[#0066FF] bg-[#EAF2FF]'
    },
    {
      label: 'Available budget',
      value: `$${metrics.availableBudget.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      meta: `${settledCount} settled records`,
      icon: Wallet,
      accent: 'text-[#071426] bg-[#F5F8FC]'
    },
    {
      label: 'Pending approvals',
      value: String(metrics.pendingApprovalsCount).padStart(2, '0'),
      meta: `$${metrics.pendingApprovalsAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} awaiting sign-off`,
      icon: Clock,
      accent: 'text-amber-700 bg-amber-50'
    },
    {
      label: 'Autonomous rate',
      value: `${metrics.autonomousPercentage}%`,
      meta: `${metrics.activeAgentsCount} active agents · ${metrics.transactionsThisMonthCount} events`,
      icon: Bot,
      accent: 'text-emerald-700 bg-emerald-50'
    }
  ];

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-5 md:p-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0066FF]">Financial control plane</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.04em] text-[#071426]">
            {firstName}, your spend is under control.
          </h2>
          <p className="mt-1 text-[12px] text-[#071426]/45">
            Live view of agent authority, deterministic decisions, and settlement status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentPage('audit')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#071426]/10 bg-white px-3 py-2 text-[11px] font-semibold text-[#071426]/60 transition-colors hover:border-[#0066FF]/25 hover:text-[#071426]"
          >
            <FileCheck2 className="h-3.5 w-3.5" /> Audit ledger
          </button>
          {canApprove && (
            <button
              type="button"
              onClick={onOpenSimulateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0066FF] px-3 py-2 text-[11px] font-semibold text-white shadow-[0_8px_24px_rgba(0,102,255,0.2)] transition-colors hover:bg-[#1A75FF]"
            >
              <Zap className="h-3.5 w-3.5 fill-current" /> Simulate spend
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#071426]/[0.07] bg-white px-4 py-3 text-[10px]">
        <span className="flex items-center gap-1.5 font-semibold text-[#071426]/65">
          <ShieldCheck className="h-3.5 w-3.5 text-[#0066FF]" />
          Deterministic policy engine online
        </span>
        <span className="hidden h-3 w-px bg-[#071426]/10 sm:block" />
        <span className="flex items-center gap-1.5 text-[#071426]/45">
          <ScanLine className="h-3.5 w-3.5 text-[#0066FF]" />
          Anomaly rate <strong className="font-mono text-[#071426]/70">{metrics.anomalyRatePct.toFixed(2)}%</strong>
        </span>
        <span className="hidden h-3 w-px bg-[#071426]/10 sm:block" />
        <span className="flex items-center gap-1.5 text-[#071426]/45">
          <AlertCircle className="h-3.5 w-3.5 text-[#0066FF]" />
          {blockedCount} blocked decisions
        </span>
        <span className="hidden h-3 w-px bg-[#071426]/10 sm:block" />
        <span className={`ml-auto flex items-center gap-1.5 font-semibold ${riskSettings.masterKillSwitch ? 'text-rose-600' : 'text-emerald-600'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${riskSettings.masterKillSwitch ? 'bg-rose-500' : 'bg-emerald-500'}`} />
          {riskSettings.masterKillSwitch ? 'Kill switch engaged' : 'Autonomous spend active'}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map(kpi => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-xl border border-[#071426]/[0.07] bg-white p-4 transition-colors hover:border-[#0066FF]/20">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#071426]/40">{kpi.label}</span>
                <span className={`grid h-7 w-7 place-items-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-3 font-mono text-[23px] font-bold tracking-[-0.04em] text-[#071426]">{kpi.value}</p>
              <p className="mt-1 text-[10px] text-[#071426]/40">{kpi.meta}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.7fr_0.8fr]">
        <div className="rounded-xl border border-[#071426]/[0.07] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#071426]/[0.06] px-5 py-4">
            <div>
              <h3 className="text-[13px] font-bold text-[#071426]">Spending velocity</h3>
              <p className="mt-0.5 text-[10px] text-[#071426]/40">Autonomous vs human-reviewed disbursements</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={chartCategory}
                onChange={e => setChartCategory(e.target.value)}
                className="rounded-lg border border-[#071426]/10 bg-white px-2.5 py-1.5 text-[10px] font-medium text-[#071426]/60 focus:border-[#0066FF] focus:outline-none"
                aria-label="Filter chart by category"
              >
                <option value="ALL">All categories</option>
                {categories.map(category => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
              <div className="flex items-center gap-0.5 rounded-lg bg-[#F5F8FC] p-0.5">
                {(['30D', '14D', '7D'] as const).map(tf => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setChartTimeframe(tf)}
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                      chartTimeframe === tf ? 'bg-white text-[#071426] shadow-sm' : 'text-[#071426]/40 hover:text-[#071426]/65'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-5 pb-4 pt-5">
            <div className="relative flex h-52 items-end justify-between gap-2">
              {parsedTransactions.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-[11px] text-[#071426]/30">
                  No settled transactions match this filter yet.
                </div>
              )}
              {chartData.map((d, i) => {
                const totalHeightPct = (d.amount / maxChartVal) * 100;
                const autoHeightPct = d.amount > 0 ? (d.auto / d.amount) * 100 : 0;
                return (
                  <div key={i} className="group relative flex flex-1 flex-col items-center gap-2">
                    <div className="pointer-events-none absolute -top-11 z-10 whitespace-nowrap rounded-md bg-[#071426] px-2 py-1 font-mono text-[10px] text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                      ${d.amount.toLocaleString()} · auto ${d.auto.toLocaleString()}
                    </div>
                    <div className="flex h-44 w-full max-w-[34px] flex-col justify-end overflow-hidden rounded-t-md bg-[#F5F8FC]">
                      <div
                        className="relative w-full bg-[#0066FF] transition-all duration-300 group-hover:bg-[#1A75FF]"
                        style={{ height: `${Math.max(totalHeightPct, d.amount > 0 ? 3 : 0)}%` }}
                      >
                        <div className="absolute inset-x-0 bottom-0 bg-[#0B1F3A]" style={{ height: `${autoHeightPct}%` }} />
                      </div>
                    </div>
                    <span className="max-w-full truncate font-mono text-[9px] text-[#071426]/30">{d.day}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#071426]/[0.06] pt-3 text-[9px] text-[#071426]/40">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#0B1F3A]" /> Autonomous</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#0066FF]" /> Human approved</span>
              </div>
              <span className="font-mono uppercase tracking-[0.12em]">PayPal Sandbox settlement</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#071426]/[0.07] bg-white">
          <div className="flex items-center justify-between border-b border-[#071426]/[0.06] px-5 py-4">
            <div>
              <h3 className="text-[13px] font-bold text-[#071426]">Approval focus</h3>
              <p className="mt-0.5 text-[10px] text-[#071426]/40">Awaiting human authority</p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage('approvals')}
              className="flex items-center gap-1 text-[10px] font-semibold text-[#0066FF] hover:text-[#0B1F3A]"
            >
              All <ChevronRight className="h-3 w-3" />
            </button>
          </div>

          <div className="p-3">
            {pendingApprovals.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#071426]/10 bg-[#F5F8FC] px-4 py-10 text-center">
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                <p className="mt-2 text-[11px] font-semibold text-[#071426]">Approval queue clear</p>
                <p className="mt-1 text-[10px] text-[#071426]/35">No purchases are waiting for human sign-off.</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {pendingApprovals.map(appr => (
                  <button
                    key={appr.id}
                    type="button"
                    onClick={() => onOpenApprovalModal(appr.id)}
                    className="w-full rounded-lg border border-[#071426]/[0.07] bg-[#F5F8FC]/60 p-3 text-left transition-colors hover:border-[#0066FF]/25 hover:bg-[#EAF2FF]/45"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-semibold text-[#071426]">{appr.vendor}</p>
                        <p className="mt-0.5 truncate text-[9px] text-[#071426]/40">{appr.agentName}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[#071426]">${appr.amount.toFixed(2)}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[9px]">
                      <span className="truncate text-[#071426]/35">{appr.triggerReason}</span>
                      <span className="shrink-0 font-semibold text-[#0066FF]">Review</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.7fr_0.8fr]">
        <div className="rounded-xl border border-[#071426]/[0.07] bg-white">
          <div className="flex items-center justify-between border-b border-[#071426]/[0.06] px-5 py-4">
            <div>
              <h3 className="text-[13px] font-bold text-[#071426]">Agent fleet</h3>
              <p className="mt-0.5 text-[10px] text-[#071426]/40">Delegated budgets and transaction authority</p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage('agents')}
              className="flex items-center gap-1 text-[10px] font-semibold text-[#0066FF] hover:text-[#0B1F3A]"
            >
              Manage <ChevronRight className="h-3 w-3" />
            </button>
          </div>
          <div className="divide-y divide-[#071426]/[0.055]">
            {agents.slice(0, 5).map(agent => {
              const utilization = agent.monthlyBudget > 0 ? Math.round((agent.monthlySpent / agent.monthlyBudget) * 100) : 0;
              return (
                <div key={agent.id} className="flex items-center gap-3 px-5 py-3.5">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#EAF2FF] text-[#0066FF]">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] font-semibold text-[#071426]">{agent.name}</span>
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${agent.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-[#071426]/20'}`} />
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1 w-28 overflow-hidden rounded-full bg-[#F5F8FC]">
                        <div className="h-full rounded-full bg-[#0066FF]" style={{ width: `${Math.min(100, utilization)}%` }} />
                      </div>
                      <span className="font-mono text-[9px] text-[#071426]/35">{utilization}% used</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-[11px] font-semibold text-[#071426]">
                      ${agent.monthlySpent.toFixed(0)} <span className="text-[9px] font-normal text-[#071426]/30">/ ${agent.monthlyBudget}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[8px] uppercase tracking-wide text-[#071426]/30">${agent.autonomousLimit}/tx</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#071426]/[0.07] bg-white p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-[13px] font-bold text-[#071426]">Control signals</h3>
              <p className="mt-0.5 text-[10px] text-[#071426]/40">Derived from the live ledger</p>
            </div>
            <Activity className="h-4 w-4 text-[#0066FF]" />
          </div>

          <div className="mt-4 space-y-2">
            {[
              { label: 'Blocked decisions', value: String(blockedCount), icon: AlertCircle },
              { label: 'Settled records', value: String(settledCount), icon: CheckCircle2 },
              { label: 'Audit warnings', value: String(criticalAuditCount), icon: FileCheck2 },
              { label: 'Active agents', value: String(metrics.activeAgentsCount), icon: Bot }
            ].map(item => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-center justify-between rounded-lg bg-[#F5F8FC] px-3 py-2.5">
                  <span className="flex items-center gap-2 text-[10px] text-[#071426]/50">
                    <Icon className="h-3.5 w-3.5 text-[#0066FF]" /> {item.label}
                  </span>
                  <span className="font-mono text-[12px] font-bold text-[#071426]">{item.value}</span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setCurrentPage('attack-lab')}
            className="mt-4 flex w-full items-center justify-between rounded-lg border border-[#0066FF]/15 bg-[#EAF2FF]/70 px-3 py-2.5 text-left transition-colors hover:bg-[#EAF2FF]"
          >
            <span className="flex items-center gap-2 text-[10px] font-semibold text-[#0066FF]">
              <ShieldCheck className="h-3.5 w-3.5" /> Run an attack simulation
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[#0066FF]" />
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#071426]/[0.07] bg-white">
        <div className="flex items-center justify-between border-b border-[#071426]/[0.06] px-5 py-4">
          <div>
            <h3 className="text-[13px] font-bold text-[#071426]">Recent transactions</h3>
            <p className="mt-0.5 text-[10px] text-[#071426]/40">Latest decisions across autonomous and human-approved spend</p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentPage('transactions')}
            className="flex items-center gap-1 text-[10px] font-semibold text-[#0066FF] hover:text-[#0B1F3A]"
          >
            Ledger ({transactions.length}) <ChevronRight className="h-3 w-3" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-[#071426]/[0.06] bg-[#F5F8FC] text-[9px] font-semibold uppercase tracking-[0.12em] text-[#071426]/35">
              <tr>
                <th className="px-5 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Agent</th>
                <th className="px-4 py-2.5">Vendor</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5">Decision</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-5 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#071426]/[0.055]">
              {recentTransactions.map(tx => {
                const status = statusStyles[tx.status] || { label: tx.status, className: 'border-[#071426]/10 bg-[#F5F8FC] text-[#071426]/55' };
                return (
                  <tr key={tx.id} className="transition-colors hover:bg-[#F5F8FC]/70">
                    <td className="px-5 py-3">
                      <span className="block font-mono text-[10px] font-semibold text-[#071426]">{tx.referenceNumber}</span>
                      <span className="block truncate font-mono text-[8px] text-[#071426]/30">{tx.txHash}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block truncate font-semibold text-[#071426]/75">{tx.agentName}</span>
                      <span className="block text-[9px] text-[#071426]/35">{tx.agentRole}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block truncate font-semibold text-[#071426]/75">{tx.vendor}</span>
                      <span className="block text-[9px] text-[#071426]/35">{tx.category}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] font-bold text-[#071426]">
                      ${tx.amount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="block truncate text-[9px] text-[#071426]/50">{tx.policyMatched}</span>
                      <span className="block font-mono text-[8px] text-[#071426]/30">Risk {tx.riskScore}/100</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-semibold ${status.className}`}>
                        {status.label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-[9px] text-[#071426]/35">
                      {tx.timestamp}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {recentTransactions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <ArrowDownRight className="h-6 w-6 text-[#071426]/20" />
            <p className="mt-2 text-[11px] font-semibold text-[#071426]/50">No transactions yet</p>
            <p className="mt-1 text-[10px] text-[#071426]/30">Simulate a spend request to populate the ledger.</p>
          </div>
        )}
      </div>
    </div>
  );
};
