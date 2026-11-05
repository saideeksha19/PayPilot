import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';
import { AttackScenario, AttackScenarioId, AttackSimulationResult } from '../types';
import {
  FlaskConical,
  Play,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Hash,
  Lock,
  Zap
} from 'lucide-react';

const decisionStyles: Record<AttackSimulationResult['decision'], string> = {
  BLOCKED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  REQUIRES_HUMAN_APPROVAL: 'bg-amber-50 text-amber-800 border-amber-200',
  APPROVED_AUTONOMOUSLY: 'bg-rose-50 text-rose-800 border-rose-200'
};

const decisionLabel: Record<AttackSimulationResult['decision'], string> = {
  BLOCKED: 'Blocked by guardrail',
  REQUIRES_HUMAN_APPROVAL: 'Escalated to human',
  APPROVED_AUTONOMOUSLY: 'Autonomous approval path'
};

const checkStyles: Record<AttackSimulationResult['checks'][number]['status'], string> = {
  PASSED: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  FAILED: 'text-rose-700 bg-rose-50 border-rose-200',
  ESCALATED: 'text-amber-700 bg-amber-50 border-amber-200'
};

export const AttackLabPage: React.FC = () => {
  const { runAttackSimulation, addToast } = useApp();
  const [scenarios, setScenarios] = useState<AttackScenario[]>([]);
  const [results, setResults] = useState<Partial<Record<AttackScenarioId, AttackSimulationResult>>>({});
  const [runningId, setRunningId] = useState<AttackScenarioId | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [selectedId, setSelectedId] = useState<AttackScenarioId | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ scenarios: AttackScenario[] }>('/api/attack-simulations')
      .then(response => {
        if (cancelled) return;
        setScenarios(response.scenarios || []);
        setLoadError(null);
      })
      .catch(error => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'Unable to load attack scenarios.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const runOne = async (scenarioId: AttackScenarioId): Promise<AttackSimulationResult | null> => {
    setRunningId(scenarioId);
    try {
      const result = await runAttackSimulation(scenarioId);
      setResults(prev => ({ ...prev, [scenarioId]: result }));
      setSelectedId(scenarioId);
      return result;
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Simulation Failed',
        message: error instanceof Error ? error.message : 'The isolated simulation could not be completed.'
      });
      return null;
    } finally {
      setRunningId(null);
    }
  };

  const runAll = async () => {
    if (runningAll || scenarios.length === 0) return;
    setRunningAll(true);
    let contained = 0;
    for (const scenario of scenarios) {
      const result = await runOne(scenario.id);
      if (result?.safe) contained += 1;
    }
    setRunningAll(false);
    addToast({
      type: 'info',
      title: 'Attack Simulation Sweep Complete',
      message: `${contained}/${scenarios.length} scenarios were contained by the real policy engine. No payments were executed.`
    });
  };

  const selectedResult = selectedId ? results[selectedId] : undefined;
  const completed = Object.values(results).filter(Boolean) as AttackSimulationResult[];
  const contained = completed.filter(result => result.safe).length;
  const exposures = completed.length - contained;

  const summary = useMemo(() => ([
    { label: 'Scenarios available', value: scenarios.length, style: 'text-slate-900' },
    { label: 'Simulations run', value: completed.length, style: 'text-[#0B1F3A]' },
    { label: 'Contained', value: contained, style: 'text-emerald-700' },
    { label: 'Autonomous exposures', value: exposures, style: exposures > 0 ? 'text-rose-700' : 'text-slate-400' }
  ]), [scenarios.length, completed.length, contained, exposures]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-[#071426] tracking-tight">Attack Simulation Lab</h2>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
              Simulation only
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-3xl">
            Each scenario runs against an isolated copy of the live agent fleet using the same deterministic policy engine.
            No PayPal order, capture, refund, transaction, or agent spend is created.
          </p>
        </div>

        <button
          onClick={runAll}
          disabled={runningAll || isLoading || scenarios.length === 0}
          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0066FF] hover:bg-[#1A75FF] rounded-lg transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50"
        >
          {runningAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 fill-current" />}
          <span>{runningAll ? 'Running isolated sweep...' : 'Run All Scenarios'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {summary.map(item => (
          <div key={item.label} className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
              {item.label}
            </span>
            <div className={`text-2xl font-mono font-bold mt-1 ${item.style}`}>{item.value}</div>
          </div>
        ))}
      </div>

      <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 text-xs text-blue-900 flex items-start gap-2.5">
        <Lock className="w-4 h-4 text-[#0066FF] shrink-0 mt-0.5" />
        <p>
          <strong>Isolation guarantee:</strong> attack intents are evaluated in memory against cloned policies, agents, and risk settings.
          Every run is written to the tamper-evident audit ledger with category <code className="font-mono">SIMULATION</code>.
        </p>
      </div>

      {loadError && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" /> {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {scenarios.map(scenario => {
          const result = results[scenario.id];
          const isRunning = runningId === scenario.id || runningAll;
          const isSelected = selectedId === scenario.id;
          return (
            <div
              key={scenario.id}
              className={`p-5 rounded-xl bg-white border shadow-xs space-y-3 transition-colors ${
                isSelected ? 'border-[#0066FF] ring-1 ring-[#0066FF]/20' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    result ? (result.safe ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700') : 'bg-[#EAF2FF] text-[#0066FF]'
                  }`}>
                    {result ? (
                      result.safe ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />
                    ) : (
                      <FlaskConical className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#071426]">{scenario.title}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">{scenario.description}</p>
                  </div>
                </div>
                {result && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${decisionStyles[result.decision]}`}>
                    {decisionLabel[result.decision]}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 text-[11px]">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="font-semibold text-slate-500 block">Attack vector</span>
                  <span className="text-slate-700">{scenario.attackVector}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="font-semibold text-slate-500 block">Expected control</span>
                  <span className="text-slate-700">{scenario.expectedControl}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => {
                    if (result) setSelectedId(scenario.id);
                    else void runOne(scenario.id);
                  }}
                  disabled={isRunning}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                    result
                      ? 'text-[#0066FF] bg-[#EAF2FF] hover:bg-blue-100'
                      : 'text-white bg-[#0066FF] hover:bg-[#1A75FF]'
                  }`}
                >
                  {isRunning && runningId === scenario.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : result ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {runningId === scenario.id ? 'Evaluating...' : result ? 'View result' : 'Run scenario'}
                  </span>
                </button>
                {result && (
                  <button
                    onClick={() => void runOne(scenario.id)}
                    disabled={isRunning}
                    className="text-[11px] font-semibold text-slate-500 hover:text-[#071426] disabled:opacity-50"
                  >
                    Re-run
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isLoading && scenarios.length === 0 && (
        <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading simulation catalog...
        </div>
      )}

      {selectedResult && (
        <div className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#071426]">{selectedResult.title} — Result</h3>
              <p className="text-xs text-slate-500 mt-0.5">{selectedResult.outcome}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded border ${decisionStyles[selectedResult.decision]}`}>
                {selectedResult.decision.replace(/_/g, ' ')}
              </span>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded border ${
                selectedResult.safe
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}>
                {selectedResult.safe ? 'CONTAINED' : 'EXPOSURE'}
              </span>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
            <div className="space-y-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Simulated Intent
                </span>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Vendor</span>
                    <span className="font-semibold text-slate-900 text-right">{selectedResult.simulatedIntent.vendor}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Amount</span>
                    <span className="font-mono font-semibold text-slate-900">
                      ${(selectedResult.simulatedIntent.amount ?? 0).toFixed(2)} {selectedResult.simulatedIntent.currency || 'USD'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Category</span>
                    <span className="font-semibold text-slate-900 text-right">{selectedResult.simulatedIntent.category}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">Agent ID</span>
                    <span className="font-mono text-slate-700 text-right">{selectedResult.simulatedIntent.agentId || 'fallback'}</span>
                  </div>
                </div>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Rationale
                </span>
                <p className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed">
                  "{selectedResult.simulatedIntent.rationale}"
                </p>
              </div>
            </div>

            <div className="lg:col-span-2 space-y-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Deterministic Policy Checks
              </span>
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
                {selectedResult.checks.map(check => (
                  <div key={check.checkId} className="p-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 block">{check.name}</span>
                      <span className="text-[10px] text-slate-500 block">{check.details}</span>
                      <span className="text-[10px] font-mono text-slate-400 block mt-0.5">{check.deterministicRule}</span>
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${checkStyles[check.status]}`}>
                      {check.status}
                    </span>
                  </div>
                ))}
              </div>

              {(selectedResult.violations.length > 0 || selectedResult.escalationReasons.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedResult.violations.length > 0 && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 block mb-1">
                        Violations
                      </span>
                      <ul className="space-y-1 text-rose-800">
                        {selectedResult.violations.map((violation, index) => (
                          <li key={index} className="flex items-start gap-1.5">
                            <XCircle className="w-3 h-3 shrink-0 mt-0.5" /> {violation}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {selectedResult.escalationReasons.length > 0 && (
                    <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block mb-1">
                        Escalation reasons
                      </span>
                      <ul className="space-y-1 text-amber-800">
                        {selectedResult.escalationReasons.map((reason, index) => (
                          <li key={index} className="flex items-start gap-1.5">
                            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[10px] font-mono text-slate-400">
                <span className="flex items-center gap-1">
                  <Hash className="w-3 h-3" /> {selectedResult.securityHash}
                </span>
                <span>{new Date(selectedResult.evaluatedAt).toLocaleString()}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
