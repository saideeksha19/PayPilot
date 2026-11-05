import React from 'react';
import { useApp } from '../../context/AppContext';
import {
  Bot,
  Download,
  LogOut,
  Menu,
  RotateCcw,
  Sparkles,
  UserCircle2,
  Zap
} from 'lucide-react';

interface HeaderProps {
  onOpenSimulateModal: () => void;
  onOpenCreateAgentModal: () => void;
  onOpenNav: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSimulateModal,
  onOpenCreateAgentModal,
  onOpenNav
}) => {
  const {
    currentPage,
    exportTransactionsCSV,
    resetDemoData,
    approvals,
    authUser,
    logout,
    systemStatus,
    organizationSettings,
    canManageAgents,
    canManageKillSwitch,
    canApprove
  } = useApp();

  const pageTitles: Record<string, { title: string; subtitle: string }> = {
    dashboard: {
      title: 'Overview',
      subtitle: 'Spend, decisions, approvals, and agent activity in one governed view'
    },
    agents: {
      title: 'AI Agents',
      subtitle: 'Delegated purchasing agents with individual limits and payment authority'
    },
    transactions: {
      title: 'Transactions',
      subtitle: 'Settled, pending, blocked, and refunded payment records'
    },
    approvals: {
      title: 'Approvals',
      subtitle: 'Human review for purchases outside autonomous authority'
    },
    policies: {
      title: 'Policies',
      subtitle: 'Deterministic rules, budget limits, and escalation thresholds'
    },
    risk: {
      title: 'Risk & Security',
      subtitle: 'Velocity controls, anomaly sensitivity, and emergency boundaries'
    },
    'attack-lab': {
      title: 'Attack Lab',
      subtitle: 'Adversarial scenarios evaluated by the real deterministic policy engine'
    },
    audit: {
      title: 'Audit Ledger',
      subtitle: 'Tamper-evident history of decisions, approvals, and policy changes'
    },
    settings: {
      title: 'Settings',
      subtitle: 'Organization, AI model, PayPal Sandbox, and platform configuration'
    }
  };

  const currentMeta = pageTitles[currentPage] || { title: 'Console', subtitle: '' };
  const pendingCount = approvals.filter(a => a.status === 'PENDING').length;

  return (
    <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-moonlight/40 bg-white px-4 md:px-7">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenNav}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-moonlight/20 text-muted lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-[15px] font-bold tracking-[-0.02em] text-primary">
              {currentMeta.title}
            </h1>
            {currentPage === 'approvals' && pendingCount > 0 && (
              <span className="rounded-md border border-electric/20 bg-moonlight px-2 py-0.5 text-[10px] font-semibold text-electric">
                {pendingCount} pending
              </span>
            )}
          </div>
          <p className="mt-0.5 hidden truncate text-[11px] font-medium text-muted sm:block">
            {currentMeta.subtitle}
          </p>
        </div>
      </div>

      <div className="hidden items-center gap-2 text-[10px] text-muted xl:flex">
        <div className="flex items-center gap-1.5 rounded-lg border border-moonlight/20 bg-moonlight/40 px-2.5 py-1.5">
          <span className={`h-1.5 w-1.5 rounded-full ${systemStatus?.paypalConfigured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <span className="font-semibold text-primary/70">PayPal</span>
          <span className="text-muted">PayPal ready</span>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-moonlight/20 bg-moonlight/40 px-2.5 py-1.5">
          <Sparkles className="h-3 w-3 text-electric" />
          
          
        </div>

        {systemStatus?.authMode && (
          <div className="rounded-lg border border-moonlight/20 bg-moonlight/40 px-2.5 py-1.5 font-semibold uppercase tracking-wide text-primary/60">
            {systemStatus.authMode}
          </div>
        )}

        {canManageKillSwitch && (
          <button
            type="button"
            onClick={resetDemoData}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-moonlight hover:text-primary"
            title="Reset sandbox data to baseline"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={exportTransactionsCSV}
          className="flex items-center gap-1.5 rounded-lg border border-moonlight/20 bg-white px-2.5 py-2 text-[11px] font-semibold text-muted transition-colors hover:border-electric/30 hover:text-primary"
          title="Download the transaction ledger as CSV"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        {currentPage === 'agents' && canManageAgents ? (
          <button
            type="button"
            onClick={onOpenCreateAgentModal}
            className="flex items-center gap-1.5 rounded-lg bg-electric px-3 py-2 text-[11px] font-semibold text-white shadow-[0_8px_24px_rgba(57,120,246,0.22)] transition-colors hover:bg-electric/90"
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Deploy Agent</span>
          </button>
        ) : canApprove ? (
          <button
            type="button"
            onClick={onOpenSimulateModal}
            className="flex items-center gap-1.5 rounded-lg bg-electric px-3 py-2 text-[11px] font-semibold text-white shadow-[0_8px_24px_rgba(57,120,246,0.22)] transition-colors hover:bg-electric/90"
          >
            <Zap className="h-3.5 w-3.5 fill-current" />
            <span className="hidden sm:inline">Simulate Spend</span>
          </button>
        ) : null}

        {authUser && (
          <div className="ml-1 flex items-center gap-2 border-l border-moonlight/20 pl-2.5">
            <div className="hidden flex-col items-end leading-tight 2xl:flex">
              <span className="text-[11px] font-semibold text-primary">{authUser.name}</span>
              <span className="font-mono text-[8px] uppercase tracking-[0.12em] text-muted">
                {authUser.role.replace(/_/g, ' ')}
              </span>
            </div>
            <UserCircle2 className="h-6 w-6 text-electric" />
            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-rose-50 hover:text-rose-600"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
