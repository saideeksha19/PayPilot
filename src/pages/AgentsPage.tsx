import React from 'react';
import { useApp } from '../context/AppContext';
import { 
  Bot, 
  CreditCard, 
  ShieldCheck, 
  PauseCircle, 
  PlayCircle, 
  Zap, 
  Plus, 
  Sparkles, 
  Activity,
  Layers,
  CheckCircle2,
  Lock
} from 'lucide-react';
import { AIAgent } from '../types';

interface AgentsPageProps {
  onOpenCreateAgentModal: () => void;
  onOpenSimulateModal: (agentId?: string) => void;
}

export const AgentsPage: React.FC<AgentsPageProps> = ({ 
  onOpenCreateAgentModal,
  onOpenSimulateModal
}) => {
  const { agents, toggleAgentStatus, riskSettings, canManageAgents, canApprove } = useApp();

  return (
    <div className="p-8 space-y-7 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#071426] tracking-tight">Autonomous AI Purchasing Fleet</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            AI agents make operational spend decisions within strict budget boundaries and zero-trust policies.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {canApprove && (
            <button
              onClick={() => onOpenSimulateModal()}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Zap className="w-3.5 h-3.5 text-[#0066FF] fill-current" />
              <span>Simulate Spend</span>
            </button>
          )}
          {canManageAgents ? (
            <button
              onClick={onOpenCreateAgentModal}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shadow-[#0066FF]/20"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Deploy AI Agent</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Read-only fleet
            </span>
          )}
        </div>
      </div>

      {/* Global Fleet Telemetry Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium">Active Autonomous Agents</span>
            <div className="text-xl font-mono font-bold text-[#071426] mt-1">
              {agents.filter(a => a.status === 'ACTIVE').length} / {agents.length} Online
            </div>
          </div>
          <Bot className="w-6 h-6 text-[#0066FF]" />
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium">Fleet Monthly Budget Cap</span>
            <div className="text-xl font-mono font-bold text-[#071426] mt-1">
              ${agents.reduce((sum, a) => sum + a.monthlyBudget, 0).toLocaleString()} USD
            </div>
          </div>
          <CreditCard className="w-6 h-6 text-emerald-600" />
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-medium">Total Autonomous Settlements</span>
            <div className="text-xl font-mono font-bold text-[#071426] mt-1">
              {agents.reduce((sum, a) => sum + a.totalTransactionsCount, 0)} purchases
            </div>
          </div>
          <Activity className="w-6 h-6 text-indigo-600" />
        </div>
      </div>

      {/* Agents Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {agents.map(agent => {
          const budgetPct = Math.round((agent.monthlySpent / agent.monthlyBudget) * 100);
          const isPaused = agent.status === 'PAUSED';

          return (
            <div 
              key={agent.id}
              className={`rounded-xl border bg-white shadow-xs p-5 flex flex-col justify-between transition-all duration-200 ${
                isPaused ? 'border-slate-200 opacity-80' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                {/* Agent Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm shadow-xs"
                      style={{ backgroundColor: agent.avatarColor }}
                    >
                      <Bot className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#071426]">{agent.name}</h3>
                      <p className="text-[11px] text-slate-500 font-medium">{agent.role}</p>
                    </div>
                  </div>

                  <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${
                    agent.status === 'ACTIVE' 
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200/60'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                    {agent.status}
                  </span>
                </div>

                {/* Mandate Description */}
                <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                  {agent.description}
                </p>

                {/* Spend & Limits Matrix */}
                <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200/70 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Autonomous Limit / Tx:</span>
                    <span className="font-mono font-bold text-[#071426]">${agent.autonomousLimit.toFixed(2)}</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Monthly Budget:</span>
                      <span className="font-mono text-xs text-slate-700">
                        <strong>${agent.monthlySpent.toFixed(0)}</strong> / ${agent.monthlyBudget} ({budgetPct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-300 ${
                          budgetPct > 90 ? 'bg-rose-500' : budgetPct > 70 ? 'bg-amber-500' : 'bg-[#0066FF]'
                        }`}
                        style={{ width: `${Math.min(100, budgetPct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Virtual Card & Category */}
                <div className="mt-3.5 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">Virtual Card:</span>
                    <span className="font-mono text-xs text-slate-800 flex items-center gap-1 font-medium">
                      <CreditCard className="w-3.5 h-3.5 text-[#0066FF]" />
                      •••• {agent.cardLast4}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">Categories:</span>
                    <span className="font-medium text-slate-800 truncate max-w-[170px]">
                      {agent.assignedCategories.join(', ')}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">AI Model Brain:</span>
                    <span className="font-mono text-[11px] text-slate-700 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-[#0066FF]" />
                      {agent.model}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card Footer Actions */}
              <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                {canManageAgents ? (
                  <button
                    onClick={() => toggleAgentStatus(agent.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 ${
                      isPaused
                        ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {isPaused ? <PlayCircle className="w-3.5 h-3.5" /> : <PauseCircle className="w-3.5 h-3.5" />}
                    <span>{isPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Locked
                  </span>
                )}

                {canApprove && (
                  <button
                    disabled={isPaused || riskSettings.masterKillSwitch}
                    onClick={() => onOpenSimulateModal(agent.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] active:bg-[#0B1F3A] rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs disabled:opacity-40"
                  >
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>Simulate Purchase</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
