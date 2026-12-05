import React from 'react';
import { Activity, BarChart3, Check, Flame, Plus, Target, TrendingUp, UserCheck, Zap } from 'lucide-react';
import { CricketMatchDetail } from '../../api/types';
import { useSlipBuilder } from '../../context/SlipBuilderContext';

export interface CricketMicroMarketsSectionProps {
  match: CricketMatchDetail;
}

export const CricketMicroMarketsSection: React.FC<CricketMicroMarketsSectionProps> = ({ match }) => {
  const mm = match.micromarkets;
  const { toggleLeg, hasLeg } = useSlipBuilder();
  if (!mm) return null;

  const isFinished = match.status === 'FINISHED';
  const worm = mm.visualizations?.worm_series || [];
  const maxRuns = Math.max(10, ...worm.map((w) => Math.max(w.par_runs, w.projected_runs)));

  const renderAddBtn = (key: string, market: string, pick: string, prob: number, odds: number) => {
    if (isFinished) return null;
    const legId = `cricket-mm-${match.event_id}-${key}`;
    const added = hasLeg(legId);
    return (
      <button
        type="button"
        onClick={() =>
          toggleLeg({
            id: legId,
            sport: 'cricket',
            match_id: Number(match.event_id) || 0,
            fixture: match.name,
            league: `${match.format_label} · ${match.league.name}`,
            market,
            pick,
            odds,
            probability: prob / 100,
            ev_edge: `${prob}% Model`,
            kickoff_utc: match.start_time_utc,
          })
        }
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
          added
            ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
            : 'bg-[#161b28] text-slate-300 border-[#242938] hover:text-white'
        }`}
      >
        {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
        <span>{added ? 'In Slip' : 'Slip'}</span>
      </button>
    );
  };

  // Build SVG polyline points for worm chart
  const W = 400;
  const H = 120;
  const parPoints = worm
    .map((w, i) => {
      const x = worm.length > 1 ? (i / (worm.length - 1)) * (W - 20) + 10 : W / 2;
      const y = H - 12 - (w.par_runs / maxRuns) * (H - 24);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const projPoints = worm
    .map((w, i) => {
      const x = worm.length > 1 ? (i / (worm.length - 1)) * (W - 20) + 10 : W / 2;
      const y = H - 12 - (w.projected_runs / maxRuns) * (H - 24);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-5">
      {/* 1. Scoring Visualizations (Worm Chart + Phase Pace) */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#21e786]" />
            <h2 className="text-sm font-bold text-white">Innings Pace &amp; Scoring Visualizations</h2>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#21e786]/15 text-[#21e786] border border-[#21e786]/30">
            Phase: {mm.phase_now}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Projected Run Worm SVG */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#21e786]" />
                Projected Scoring Worm
              </span>
              <div className="flex items-center gap-3 text-[10px] font-mono">
                <span className="text-[#21e786]">● Projected</span>
                <span className="text-slate-400">● Venue Par</span>
              </div>
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-32 overflow-visible">
              <line x1="10" y1={H - 12} x2={W - 10} y2={H - 12} stroke="#1f2637" strokeWidth="1" />
              <line x1="10" y1={H / 2} x2={W - 10} y2={H / 2} stroke="#1a2030" strokeDasharray="3 3" strokeWidth="1" />
              {parPoints && (
                <polyline fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="4 3" points={parPoints} />
              )}
              {projPoints && (
                <polyline fill="none" stroke="#21e786" strokeWidth="2.5" points={projPoints} />
              )}
            </svg>
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>Ov {worm[0]?.over ?? 1}</span>
              <span>Ov {worm[Math.floor(worm.length / 2)]?.over ?? 10}</span>
              <span>Ov {worm[worm.length - 1]?.over ?? 20} ({worm[worm.length - 1]?.projected_runs ?? 0} runs)</span>
            </div>
          </div>

          {/* Phase Pace & Wicket Hazard Bars */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-400" />
              Phase Scoring Rate &amp; Wicket Risk
            </div>
            <div className="space-y-2.5">
              {(mm.visualizations?.phases || []).map((ph) => (
                <div key={ph.phase} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 font-medium">{ph.phase}</span>
                    <span className="font-mono text-slate-300">
                      <strong className="text-[#21e786]">{ph.rpo} RPO</strong> · Wkt Risk{' '}
                      <strong className="text-amber-300">{ph.wicket_risk}%</strong>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
                    <div
                      className="h-full bg-[#21e786]"
                      style={{ width: `${Math.min(100, (ph.rpo / 12) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Parimatch-Style Micro-Market Predictions */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold text-white">
              Live Micro-Markets (Runs in Over · Odd/Even · Next Wicket · Player Milestones)
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Poisson + DLS Phase Hazard Model
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Runs in This / Next Over */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[#21e786]" />
                Runs in This / Next Over
              </span>
              <span className="text-[11px] font-mono text-sky-300">
                Proj: {mm.over_runs.expected_runs} runs
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-300 font-semibold">Over {mm.over_runs.line} Runs</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#21e786]">{mm.over_runs.over_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.over_runs.over_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('over-hi', 'Runs in Over', `Over ${mm.over_runs.line} Runs`, mm.over_runs.over_prob, mm.over_runs.over_odds)}
              </div>
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-300 font-semibold">Under {mm.over_runs.line} Runs</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-sky-300">{mm.over_runs.under_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.over_runs.under_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('over-lo', 'Runs in Over', `Under ${mm.over_runs.line} Runs`, mm.over_runs.under_prob, mm.over_runs.under_odds)}
              </div>
            </div>
          </div>

          {/* Odd / Even Markets */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-300" />
                Over &amp; Innings Odd / Even
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Innings: {mm.odd_even.innings_odd_prob}% Odd
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-300 font-semibold">Over Runs: Odd</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#21e786]">{mm.odd_even.over_odd_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.odd_even.over_odd_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('odd', 'Over Odd/Even', 'Over Runs Odd', mm.odd_even.over_odd_prob, mm.odd_even.over_odd_odds)}
              </div>
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-300 font-semibold">Over Runs: Even</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-sky-300">{mm.odd_even.over_even_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.odd_even.over_even_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('even', 'Over Odd/Even', 'Over Runs Even', mm.odd_even.over_even_prob, mm.odd_even.over_even_odds)}
              </div>
            </div>
          </div>

          {/* Next Wicket Method & Hazard */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Next Wicket Method &amp; Timing</span>
              <span className="text-[11px] font-mono text-rose-300">
                Next 2 Ov: {mm.next_wicket.in_next_2_overs_prob}% (@{mm.next_wicket.in_next_2_overs_odds.toFixed(2)})
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {mm.next_wicket.methods.map((wm) => (
                <div key={wm.method} className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-200">{wm.method}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      <span className="text-[#21e786]">{wm.prob}%</span> · @{wm.odds.toFixed(2)}
                    </div>
                  </div>
                  {renderAddBtn(`wkt-${wm.method}`, 'Next Wicket Method', `Next Wicket: ${wm.method}`, wm.prob, wm.odds)}
                </div>
              ))}
            </div>
          </div>

          {/* Match Boundaries / Sixes */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Total Match Sixes</span>
              <span className="text-[11px] font-mono text-slate-400">Line {mm.boundaries.sixes_line}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-300 font-semibold">Over {mm.boundaries.sixes_line} Sixes</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#21e786]">{mm.boundaries.over_sixes_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.boundaries.over_sixes_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('six-hi', 'Total Sixes', `Over ${mm.boundaries.sixes_line} Sixes`, mm.boundaries.over_sixes_prob, mm.boundaries.over_sixes_odds)}
              </div>
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 space-y-1.5">
                <div className="text-[11px] text-slate-300 font-semibold">Under {mm.boundaries.sixes_line} Sixes</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-sky-300">{mm.boundaries.under_sixes_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.boundaries.under_sixes_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('six-lo', 'Total Sixes', `Under ${mm.boundaries.sixes_line} Sixes`, mm.boundaries.under_sixes_prob, mm.boundaries.under_sixes_odds)}
              </div>
            </div>
          </div>
        </div>

        {/* Player To Score Milestones */}
        {mm.player_to_score.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#1e2433]">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#21e786]" />
              Player To Score Milestones
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {mm.player_to_score.map((pm, idx) => (
                <div key={`${pm.player}-${idx}`} className="rounded-xl bg-[#0e121b] border border-[#242938] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{pm.player}</span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{pm.current_score}</span>
                  </div>
                  <div className="text-[11px] text-sky-300 font-medium">{pm.market}</div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono">
                      <strong className="text-[#21e786]">{pm.prob}%</strong>{' '}
                      <span className="text-amber-300">@{pm.odds.toFixed(2)}</span>
                    </span>
                    {renderAddBtn(`pl-${idx}`, 'Player Milestone', `${pm.player} — ${pm.market}`, pm.prob, pm.odds)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
