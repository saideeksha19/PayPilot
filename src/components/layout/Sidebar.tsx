import React from 'react';
import { useApp } from '../../context/AppContext';
import { NavigationPage } from '../../types';
import {
  LayoutDashboard,
  Bot,
  ReceiptText,
  CheckSquare,
  SlidersHorizontal,
  ShieldAlert,
  History,
  Settings,
  Power,
  ChevronRight,
  FlaskConical,
  ShieldCheck
} from 'lucide-react';
import { BrandMark } from '../common/BrandMark';

interface NavItem {
  id: NavigationPage;
  label: string;
  icon: React.ElementType;
  badge?: number;
}

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onClose }) => {
  const {
    currentPage,
    setCurrentPage,
    approvals,
    agents,
    riskSettings,
    toggleMasterKillSwitch,
    authUser,
    canManageKillSwitch,
    organizationSettings
  } = useApp();

  const initials = authUser
    ? authUser.name.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()
    : '--';
  const roleLabel = authUser ? authUser.role.replace(/_/g, ' ') : 'Unauthenticated';

  const pendingApprovalsCount = approvals.filter(a => a.status === 'PENDING').length;
  const activeAgentsCount = agents.filter(a => a.status === 'ACTIVE').length;

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'agents', label: 'AI Agents', icon: Bot, badge: activeAgentsCount },
    { id: 'transactions', label: 'Transactions', icon: ReceiptText },
    { id: 'approvals', label: 'Approvals', icon: CheckSquare, badge: pendingApprovalsCount },
    { id: 'policies', label: 'Policies', icon: SlidersHorizontal },
    { id: 'risk', label: 'Risk & Security', icon: ShieldAlert },
    { id: 'attack-lab', label: 'Attack Lab', icon: FlaskConical },
    { id: 'audit', label: 'Audit Ledger', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 select-none flex-col border-r border-moonlight/30 bg-white text-primary transition-transform duration-300 lg:static lg:translate-x-0 ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="border-b border-moonlight/20 px-5 py-5">
        <button
          type="button"
          onClick={() => {
            setCurrentPage('dashboard');
            onClose();
          }}
          className="text-left"
          aria-label="PayPilot overview"
        >
          <BrandMark />
        </button>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-moonlight/20 bg-moonlight/30 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-primary">
              {organizationSettings?.companyName || 'PayPilot Console'}
            </p>
            <p className="mt-0.5 text-[9px] font-mono uppercase tracking-[0.14em] text-muted">
              Autonomous spend control
            </p>
          </div>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-moonlight text-electric">
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Dashboard navigation">
        <div className="px-3 pb-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-muted">
          Control plane
        </div>
        <div className="space-y-0.5">
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setCurrentPage(item.id);
                  onClose();
                }}
                className={`group relative flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-[12px] font-medium transition-colors ${
                  isActive
                    ? 'bg-moonlight text-primary'
                    : 'text-muted hover:bg-moonlight/40 hover:text-primary'
                }`}
              >
                {isActive && <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-electric" />}
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className={`h-4 w-4 transition-colors ${isActive ? 'text-electric' : 'text-muted group-hover:text-electric/80'}`} />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                      item.id === 'approvals'
                        ? 'bg-electric text-white'
                        : isActive
                          ? 'bg-moonlight text-electric'
                          : 'bg-moonlight/40 text-muted'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="space-y-2.5 border-t border-moonlight/20 p-3">
        <div className="rounded-xl border border-moonlight/20 bg-moonlight/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full ${riskSettings.masterKillSwitch ? 'bg-rose-400' : 'bg-emerald-400'} opacity-40 ${riskSettings.masterKillSwitch ? '' : 'animate-ping'}`}
                />
                <span className={`relative inline-flex h-2 w-2 rounded-full ${riskSettings.masterKillSwitch ? 'bg-rose-400' : 'bg-emerald-400'}`} />
              </span>
              <span className="truncate text-[11px] font-semibold text-primary">
                {riskSettings.masterKillSwitch ? 'Kill switch active' : 'Spend online'}
              </span>
            </div>
            {canManageKillSwitch ? (
              <button
                type="button"
                onClick={toggleMasterKillSwitch}
                className={`flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                  riskSettings.masterKillSwitch
                    ? 'bg-rose-500 text-white hover:bg-rose-400'
                    : 'bg-white text-primary hover:bg-moonlight hover:text-electric'
                }`}
                title={riskSettings.masterKillSwitch ? 'Restore autonomous agent spending' : 'Emergency halt: freeze all autonomous purchasing'}
              >
                <Power className="h-2.5 w-2.5" />
                {riskSettings.masterKillSwitch ? 'Resume' : 'Freeze'}
              </button>
            ) : (
              <span className="text-[9px] font-mono uppercase tracking-wide text-muted">Read-only</span>
            )}
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
            {riskSettings.masterKillSwitch
              ? 'All autonomous agent payment execution is frozen.'
              : canManageKillSwitch
                ? 'Deterministic guardrails active across all agents.'
                : 'Only a CFO or Super Admin can operate the kill switch.'}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-lg px-2 py-1.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-electric/20 bg-moonlight text-electric text-[10px] font-bold">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-primary">{authUser?.name || 'Signed out'}</p>
              <p className="mt-0.5 truncate text-[9px] font-mono uppercase tracking-[0.1em] text-muted">
                {roleLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setCurrentPage('settings');
              onClose();
            }}
            className="rounded p-1 text-muted hover:bg-white hover:text-primary"
            title="Open settings"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  );
};
