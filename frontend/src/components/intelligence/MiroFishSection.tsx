import React, { useEffect, useState } from 'react';
import { Bot, CheckCircle2, Info, Play, Sparkles, Layers } from 'lucide-react';
import { apiClient } from '../../api/client';
import { MirofishSection as MirofishData } from '../../api/types';

export interface MiroFishSectionProps {
  mirofish: MirofishData;
  matchId?: number;
  temporalMode?: string;
}

const SCENARIO_OPTIONS: { id: string; label: string }[] = [
  { id: 'baseline', label: 'Baseline' },
  { id: 'home_strength_up', label: 'Home +10%' },
  { id: 'home_strength_down', label: 'Home -10%' },
  { id: 'away_strength_up', label: 'Away +10%' },
  { id: 'away_strength_down', label: 'Away -10%' },
  { id: 'high_scoring', label: 'High Scoring' },
  { id: 'low_scoring', label: 'Low Scoring' },
];

export const MiroFishSection: React.FC<MiroFishSectionProps> = ({
  mirofish,
  matchId,
  temporalMode = 'strict_prematch',
}) => {
  const [selectedScenario, setSelectedScenario] = useState<string>('baseline');
  const [resultsById, setResultsById] = useState<Record<string, any>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  useEffect(() => {
    const initial: Record<string, any> = {};
    for (const s of mirofish.scenarios || []) {
      const sid = s?.scenario_id || s?.scenario;
      if (sid) {
        initial[sid] = s;
      }
    }
    setResultsById(initial);
    const firstId = mirofish.scenarios?.[0]?.scenario_id || mirofish.scenarios?.[0]?.scenario;
    if (firstId) {
      setSelectedScenario(firstId);
    }
  }, [mirofish]);

  const activeScenario =
    resultsById[selectedScenario] || mirofish.scenarios?.[0];
  const isOk =
    activeScenario?.status === 'ok' ||
    (mirofish.status === 'ok' && Boolean(activeScenario));
  const activeProvider = activeScenario?.provider || mirofish.provider || 'default';

  const handleRunScenario = async (scenarioId: string) => {
    if (!matchId || isRunning || isBatchRunning) return;
    setSelectedScenario(scenarioId);
    setRunError(null);
    setIsRunning(true);
    try {
      const res = await apiClient.runMirofishScenario(matchId, scenarioId, temporalMode);
      if (res && res.scenario_id) {
        setResultsById((prev) => ({ ...prev, [res.scenario_id]: res }));
      }
    } catch (err: any) {
      setRunError(err?.message || 'Failed to run MiroFish scenario');
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunBatch = async () => {
    if (!matchId || isRunning || isBatchRunning) return;
    setRunError(null);
    setIsBatchRunning(true);
    try {
      const res = await apiClient.runMirofishBatch(
        matchId,
        SCENARIO_OPTIONS.map((o) => o.id),
        temporalMode,
      );
      const next: Record<string, any> = { ...resultsById };
      for (const item of res?.scenarios || []) {
        if (item?.scenario_id && item?.result) {
          next[item.scenario_id] = item.result;
        }
      }
      setResultsById(next);
    } catch (err: any) {
      setRunError(err?.message || 'Failed to run MiroFish batch');
    } finally {
      setIsBatchRunning(false);
    }
  };

  const sensitivityObs = Array.isArray(activeScenario?.structured_observations)
    ? activeScenario.structured_observations.find(
        (o: any) => o.kind === 'sensitivity' && o.detail?.delta_pp,
      )
    : undefined;
  const deltaPp = sensitivityObs?.detail?.delta_pp;
  const simXg = sensitivityObs?.detail?.simulated_xg;

  const observationList: { kind: string; statement: string }[] = Array.isArray(
    activeScenario?.structured_observations,
  )
    ? activeScenario.structured_observations
    : activeScenario?.structured_observations &&
      typeof activeScenario.structured_observations === 'object'
    ? Object.entries(activeScenario.structured_observations).map(([k, v]) => ({
        kind: `${k.replace(/_/g, ' ')}:`,
        statement: String(v),
      }))
    : [];

  return (
    <section
      aria-labelledby="mirofish-heading"
      className="rounded-xl border border-surface-border bg-surface-card p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-brand-primary" />
          <div>
            <h2 id="mirofish-heading" className="font-semibold text-sm text-slate-100">
              MiroFish Qualitative Simulation
            </h2>
            <p className="text-[11px] text-slate-400">
              Isolated scenario stress-testing layer (never mutates statistical predictions)
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/25">
            SIMULATED SCENARIO EVIDENCE
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              isOk
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {isOk ? 'Active' : 'Unavailable'}
          </span>
          {matchId && (
            <>
              <button
                type="button"
                onClick={() => handleRunScenario(selectedScenario)}
                disabled={isRunning || isBatchRunning}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-brand-primary/20 text-brand-primary border border-brand-primary/30 hover:bg-brand-primary/30 disabled:opacity-50 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                {isRunning ? 'Simulating...' : 'Run Scenario'}
              </button>
              <button
                type="button"
                onClick={handleRunBatch}
                disabled={isRunning || isBatchRunning}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-surface-subtle text-slate-200 border border-surface-border hover:border-brand-primary/40 disabled:opacity-50 transition-colors"
              >
                <Layers className="w-3.5 h-3.5" />
                {isBatchRunning ? 'Running 7...' : 'Run All 7'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Scenario Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {SCENARIO_OPTIONS.map((opt) => {
          const isSelected = selectedScenario === opt.id;
          const hasResult = resultsById[opt.id]?.status === 'ok';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setSelectedScenario(opt.id);
                if (matchId && !resultsById[opt.id]) {
                  handleRunScenario(opt.id);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors ${
                isSelected
                  ? 'bg-brand-primary/20 text-brand-primary border-brand-primary/40 font-medium'
                  : 'bg-surface-subtle/60 text-slate-300 border-surface-border hover:text-slate-100'
              }`}
            >
              <span>{opt.label}</span>
              {hasResult && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
            </button>
          );
        })}
      </div>

      {runError && (
        <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {runError}
        </div>
      )}

      {!isOk || !activeScenario ? (
        <div className="p-4 rounded-lg bg-surface-subtle/50 border border-surface-border text-xs text-slate-400 space-y-2">
          <div className="flex items-center gap-2 text-slate-300 font-medium">
            <Info className="w-4 h-4 text-slate-400" />
            <span>Qualitative simulation is currently unavailable</span>
          </div>
          <p>
            MiroFish provider is not configured{mirofish.reason ? ` — ${mirofish.reason}` : '.'}{' '}
            Statistical modeling remains unaffected.
          </p>
          <div className="flex items-center gap-4 text-[11px] text-slate-500 pt-1">
            <span>Provider: {activeProvider}</span>
            <span>Contract: {mirofish.contract_version || 'v1'}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {simXg && deltaPp && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-surface-border">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Sim xG</div>
                <div className="text-sm font-semibold text-slate-100 tabular-nums mt-0.5">
                  {Number(simXg.home).toFixed(2)} - {Number(simXg.away).toFixed(2)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-surface-border">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Home Δ</div>
                <div className="text-sm font-semibold text-slate-100 tabular-nums mt-0.5">
                  {deltaPp.home >= 0 ? `+${deltaPp.home}` : deltaPp.home}pp
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-surface-border">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Draw Δ</div>
                <div className="text-sm font-semibold text-slate-100 tabular-nums mt-0.5">
                  {deltaPp.draw >= 0 ? `+${deltaPp.draw}` : deltaPp.draw}pp
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-surface-border">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Away Δ</div>
                <div className="text-sm font-semibold text-slate-100 tabular-nums mt-0.5">
                  {deltaPp.away >= 0 ? `+${deltaPp.away}` : deltaPp.away}pp
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-subtle/60 border border-surface-border">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Over 2.5 Δ</div>
                <div className="text-sm font-semibold text-slate-100 tabular-nums mt-0.5">
                  {deltaPp.over_2_5 >= 0 ? `+${deltaPp.over_2_5}` : deltaPp.over_2_5}pp
                </div>
              </div>
            </div>
          )}

          {activeScenario.narrative && (
            <div className="p-3.5 rounded-lg bg-surface-subtle border border-surface-border space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Sparkles className="w-3.5 h-3.5 text-brand-primary" />
                  <span>Scenario Narrative ({activeScenario.scenario_id || selectedScenario})</span>
                </div>
                {activeScenario.narrative_safety?.scenario_framed && (
                  <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                    Scenario-framed
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{activeScenario.narrative}</p>
            </div>
          )}

          {observationList.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-medium text-slate-300">Structured Observations</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {observationList.map((obs, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-surface-subtle/50 border border-surface-border text-xs space-y-1"
                  >
                    <div className="font-semibold text-slate-200 uppercase text-[10px] tracking-wider">
                      {obs.kind}
                    </div>
                    <div className="text-slate-300">{obs.statement}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1 border-t border-surface-border">
            <span>
              Provider: {activeProvider} · Contract: {activeScenario.contract_version || mirofish.contract_version || 'v1'}
            </span>
            {typeof activeScenario.duration_ms === 'number' && (
              <span>Simulated in {activeScenario.duration_ms}ms</span>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
