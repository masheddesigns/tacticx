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
            ? 'bg-[#FEE100]/20 text-[#FEE100] border-[#FEE100]/40'
            : 'bg-[#161b28] text-slate-300 border-[#2A2A32] hover:text-white'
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
      <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FEE100]" />
            <h2 className="text-sm font-bold text-white">Innings Pace &amp; Scoring Visualizations</h2>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#FEE100]/15 text-[#FEE100] border border-[#FEE100]/30">
            Phase: {mm.phase_now}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Projected Run Worm SVG */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#FEE100]" />
                Projected Scoring Worm
              </span>
              <div className="flex items-center gap-3 text-[10px] font-mono">
                <span className="text-[#FEE100]">● Projected</span>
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
                <polyline fill="none" stroke="#FEE100" strokeWidth="2.5" points={projPoints} />
              )}
            </svg>
            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>Ov {worm[0]?.over ?? 1}</span>
              <span>Ov {worm[Math.floor(worm.length / 2)]?.over ?? 10}</span>
              <span>Ov {worm[worm.length - 1]?.over ?? 20} ({worm[worm.length - 1]?.projected_runs ?? 0} runs)</span>
            </div>
          </div>

          {/* Phase Pace & Wicket Hazard Bars */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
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
                      <strong className="text-[#FEE100]">{ph.rpo} RPO</strong> · Wkt Risk{' '}
                      <strong className="text-amber-300">{ph.wicket_risk}%</strong>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#1D1D22] overflow-hidden flex">
                    <div
                      className="h-full bg-[#FEE100]"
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
      <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold text-white">
              Live Micro-Markets &amp; Stat-Backed Recommendations
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Poisson + DLS Phase Hazard Model
          </span>
        </div>

        {/* Top Stat-Backed Micro-Market Picks */}
        {mm.top_recommendations && mm.top_recommendations.length > 0 && (
          <div className="rounded-xl border border-[#FEE100]/30 bg-[#0d1a16] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FEE100]">
                Top Recommended Micro-Bets (Based on Live Stats &amp; Venue)
              </span>
              <span className="text-[10px] font-mono text-slate-400">Model Best Picks</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {mm.top_recommendations.map((rec) => (
                <div
                  key={rec.slip_key}
                  className="rounded-lg border border-[#FEE100]/25 bg-[#111922] p-2.5 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono uppercase text-slate-400">{rec.market}</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                        {rec.confidence}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-white">{rec.pick}</div>
                    <div className="text-[10px] text-slate-400 leading-snug">{rec.reason}</div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-[#1e2636]">
                    <span className="text-xs font-mono">
                      <strong className="text-[#FEE100]">{rec.prob}%</strong>{' '}
                      <span className="text-amber-300">@{rec.odds.toFixed(2)}</span>
                    </span>
                    {renderAddBtn(rec.slip_key, rec.market, rec.pick, rec.prob, rec.odds)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Runs in This / Next Over */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[#FEE100]" />
                Runs in This / Next Over
              </span>
              <span className="text-[11px] font-mono text-sky-300">
                Proj: {mm.over_runs.expected_runs} runs
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`rounded-lg bg-[#141925] p-2.5 space-y-1.5 border ${
                  mm.over_runs.recommendation?.side === 'over'
                    ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25'
                    : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300 font-semibold">Over {mm.over_runs.line} Runs</span>
                  {mm.over_runs.recommendation?.side === 'over' && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                      REC
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#FEE100]">{mm.over_runs.over_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.over_runs.over_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('over-hi', 'Runs in Over', `Over ${mm.over_runs.line} Runs`, mm.over_runs.over_prob, mm.over_runs.over_odds)}
              </div>
              <div
                className={`rounded-lg bg-[#141925] p-2.5 space-y-1.5 border ${
                  mm.over_runs.recommendation?.side === 'under'
                    ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25'
                    : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300 font-semibold">Under {mm.over_runs.line} Runs</span>
                  {mm.over_runs.recommendation?.side === 'under' && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                      REC
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-sky-300">{mm.over_runs.under_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.over_runs.under_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('over-lo', 'Runs in Over', `Under ${mm.over_runs.line} Runs`, mm.over_runs.under_prob, mm.over_runs.under_odds)}
              </div>
            </div>
            {mm.over_runs.recommendation && (
              <div className="text-[11px] text-slate-300 bg-[#131926] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
                <strong className="text-[#FEE100]">Pick: {mm.over_runs.recommendation.pick}</strong>{' '}
                <span className="text-slate-400">— {mm.over_runs.recommendation.reason}</span>
              </div>
            )}
          </div>

          {/* Odd / Even Markets */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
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
              <div
                className={`rounded-lg bg-[#141925] p-2.5 space-y-1.5 border ${
                  mm.odd_even.recommendation?.side === 'odd'
                    ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25'
                    : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300 font-semibold">Over Runs: Odd</span>
                  {mm.odd_even.recommendation?.side === 'odd' && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                      REC
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#FEE100]">{mm.odd_even.over_odd_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.odd_even.over_odd_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('odd', 'Over Odd/Even', 'Over Runs Odd', mm.odd_even.over_odd_prob, mm.odd_even.over_odd_odds)}
              </div>
              <div
                className={`rounded-lg bg-[#141925] p-2.5 space-y-1.5 border ${
                  mm.odd_even.recommendation?.side === 'even'
                    ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25'
                    : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300 font-semibold">Over Runs: Even</span>
                  {mm.odd_even.recommendation?.side === 'even' && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                      REC
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-sky-300">{mm.odd_even.over_even_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.odd_even.over_even_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('even', 'Over Odd/Even', 'Over Runs Even', mm.odd_even.over_even_prob, mm.odd_even.over_even_odds)}
              </div>
            </div>
            {mm.odd_even.recommendation && (
              <div className="text-[11px] text-slate-300 bg-[#131926] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
                <strong className="text-[#FEE100]">Pick: {mm.odd_even.recommendation.pick}</strong>{' '}
                <span className="text-slate-400">— {mm.odd_even.recommendation.reason}</span>
              </div>
            )}
          </div>

          {/* Next Wicket Method (2-Way & 6-Way) + Runs Before Dismissal */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Next Dismissal (2-Way, 6-Way &amp; Runs)</span>
              <span className="text-[11px] font-mono text-rose-300 shrink-0">
                Next 2 Ov: {mm.next_wicket.in_next_2_overs_prob}% (@{mm.next_wicket.in_next_2_overs_odds.toFixed(2)})
              </span>
            </div>

            {mm.next_wicket.two_way && (
              <div className="grid grid-cols-2 gap-2">
                {mm.next_wicket.two_way.map((tw) => (
                  <div
                    key={tw.method}
                    className={`rounded-lg bg-[#141925] p-2 flex items-center justify-between gap-1.5 border ${
                      mm.next_wicket.recommendation?.side === tw.method ? 'border-[#FEE100]/60' : 'border-[#2A2A32]'
                    }`}
                  >
                    <div>
                      <div className="text-[10px] font-semibold text-slate-200">2-Way: {tw.method}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        <span className="text-[#FEE100]">{tw.prob}%</span> · @{tw.odds.toFixed(2)}
                      </div>
                    </div>
                    {renderAddBtn(`wkt2-${tw.method}`, 'Dismissal 2-Way', `Dismissal: ${tw.method}`, tw.prob, tw.odds)}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(mm.next_wicket.six_way || mm.next_wicket.methods).map((wm) => {
                const isRec = mm.next_wicket.recommendation?.side === wm.method;
                return (
                  <div
                    key={wm.method}
                    className={`rounded-lg bg-[#141925] p-2 flex items-center justify-between gap-1.5 border ${
                      isRec ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25' : 'border-[#2A2A32]'
                    }`}
                  >
                    <div>
                      <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1">
                        <span>{wm.method}</span>
                        {isRec && (
                          <span className="px-1 py-0.2 rounded text-[8px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                            REC
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        <span className="text-[#FEE100]">{wm.prob}%</span> · @{wm.odds.toFixed(2)}
                      </div>
                    </div>
                    {renderAddBtn(`wkt-${wm.method}`, 'Next Wicket Method', `Next Wicket: ${wm.method}`, wm.prob, wm.odds)}
                  </div>
                );
              })}
            </div>

            {mm.next_wicket.runs_before_dismissal && (
              <div className="rounded-lg bg-[#141925] border border-[#2A2A32] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className="font-semibold text-slate-200">Runs Before Next Dismissal</span>
                  <span>Line {mm.next_wicket.runs_before_dismissal.line}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  <div className="flex items-center justify-between bg-[#0e121b] rounded px-2 py-1">
                    <span className="text-[#FEE100]">O @{mm.next_wicket.runs_before_dismissal.over_odds.toFixed(2)}</span>
                    {renderAddBtn(
                      'rbd-over',
                      'Runs Before Dismissal',
                      `Over ${mm.next_wicket.runs_before_dismissal.line}`,
                      mm.next_wicket.runs_before_dismissal.over_prob,
                      mm.next_wicket.runs_before_dismissal.over_odds
                    )}
                  </div>
                  <div className="flex items-center justify-between bg-[#0e121b] rounded px-2 py-1">
                    <span className="text-sky-300">U @{mm.next_wicket.runs_before_dismissal.under_odds.toFixed(2)}</span>
                    {renderAddBtn(
                      'rbd-under',
                      'Runs Before Dismissal',
                      `Under ${mm.next_wicket.runs_before_dismissal.line}`,
                      mm.next_wicket.runs_before_dismissal.under_prob,
                      mm.next_wicket.runs_before_dismissal.under_odds
                    )}
                  </div>
                  <div className="flex items-center justify-between bg-[#0e121b] rounded px-2 py-1">
                    <span className="text-slate-300">Even @{mm.next_wicket.runs_before_dismissal.even_odds.toFixed(2)}</span>
                    {renderAddBtn(
                      'rbd-even',
                      'Runs Before Dismissal E/O',
                      'Even',
                      mm.next_wicket.runs_before_dismissal.even_prob,
                      mm.next_wicket.runs_before_dismissal.even_odds
                    )}
                  </div>
                  <div className="flex items-center justify-between bg-[#0e121b] rounded px-2 py-1">
                    <span className="text-slate-300">Odd @{mm.next_wicket.runs_before_dismissal.odd_odds.toFixed(2)}</span>
                    {renderAddBtn(
                      'rbd-odd',
                      'Runs Before Dismissal E/O',
                      'Odd',
                      mm.next_wicket.runs_before_dismissal.odd_prob,
                      mm.next_wicket.runs_before_dismissal.odd_odds
                    )}
                  </div>
                </div>
              </div>
            )}

            {mm.next_wicket.recommendation && (
              <div className="text-[11px] text-slate-300 bg-[#131926] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
                <strong className="text-[#FEE100]">Pick: {mm.next_wicket.recommendation.pick}</strong>{' '}
                <span className="text-slate-400">— {mm.next_wicket.recommendation.reason}</span>
              </div>
            )}
          </div>

          {/* Match Boundaries / Sixes */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Total Match Sixes</span>
              <span className="text-[11px] font-mono text-slate-400">Line {mm.boundaries.sixes_line}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`rounded-lg bg-[#141925] p-2.5 space-y-1.5 border ${
                  mm.boundaries.recommendation?.side === 'over'
                    ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25'
                    : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300 font-semibold">Over {mm.boundaries.sixes_line} Sixes</span>
                  {mm.boundaries.recommendation?.side === 'over' && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                      REC
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#FEE100]">{mm.boundaries.over_sixes_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.boundaries.over_sixes_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('six-hi', 'Total Sixes', `Over ${mm.boundaries.sixes_line} Sixes`, mm.boundaries.over_sixes_prob, mm.boundaries.over_sixes_odds)}
              </div>
              <div
                className={`rounded-lg bg-[#141925] p-2.5 space-y-1.5 border ${
                  mm.boundaries.recommendation?.side === 'under'
                    ? 'border-[#FEE100]/60 ring-1 ring-[#FEE100]/25'
                    : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300 font-semibold">Under {mm.boundaries.sixes_line} Sixes</span>
                  {mm.boundaries.recommendation?.side === 'under' && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                      REC
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-sky-300">{mm.boundaries.under_sixes_prob}%</span>
                  <span className="text-xs font-mono text-amber-300">@{mm.boundaries.under_sixes_odds.toFixed(2)}</span>
                </div>
                {renderAddBtn('six-lo', 'Total Sixes', `Under ${mm.boundaries.sixes_line} Sixes`, mm.boundaries.under_sixes_prob, mm.boundaries.under_sixes_odds)}
              </div>
            </div>
            {mm.boundaries.recommendation && (
              <div className="text-[11px] text-slate-300 bg-[#131926] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
                <strong className="text-[#FEE100]">Pick: {mm.boundaries.recommendation.pick}</strong>{' '}
                <span className="text-slate-400">— {mm.boundaries.recommendation.reason}</span>
              </div>
            )}
          </div>
        </div>

        {/* Parimatch Delivery Runs, Innings Total Ladder & First 5/10 Overs */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {mm.delivery_runs && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Next Delivery (Exact &amp; O/U)</span>
                <span className="text-[10px] font-mono text-sky-300">Ball-by-Ball</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {mm.delivery_runs.exact.map((ex) => {
                  const isRec = mm.delivery_runs?.recommendation?.side === ex.outcome;
                  return (
                    <div
                      key={ex.outcome}
                      className={`rounded-lg bg-[#141925] p-2 space-y-1 border ${
                        isRec ? 'border-[#FEE100]/60' : 'border-[#2A2A32]'
                      }`}
                    >
                      <div className="text-[10px] font-semibold text-slate-200 flex items-center justify-between">
                        <span>{ex.outcome}</span>
                        {isRec && <span className="text-[8px] font-bold text-[#FEE100]">REC</span>}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        <span className="text-[#FEE100]">{ex.prob}%</span> · @{ex.odds.toFixed(2)}
                      </div>
                      {renderAddBtn(`del-${ex.outcome}`, 'Exact Delivery Runs', `Next Ball: ${ex.outcome}`, ex.prob, ex.odds)}
                    </div>
                  );
                })}
              </div>
              <div className="space-y-1 pt-1 border-t border-[#1e2433]">
                {mm.delivery_runs.totals.map((dt) => (
                  <div
                    key={dt.line}
                    className="flex items-center justify-between text-[10px] font-mono bg-[#141925] rounded px-2 py-1 border border-[#2A2A32]"
                  >
                    <span className="text-slate-300 font-semibold">Ball O/U {dt.line}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#FEE100]">O @{dt.over_odds.toFixed(2)}</span>
                      <span className="text-sky-300">U @{dt.under_odds.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
              {mm.delivery_runs.recommendation && (
                <div className="text-[11px] text-slate-300 bg-[#131926] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
                  <strong className="text-[#FEE100]">Pick: {mm.delivery_runs.recommendation.pick}</strong>{' '}
                  <span className="text-slate-400">— {mm.delivery_runs.recommendation.reason}</span>
                </div>
              )}
            </div>
          )}

          {mm.innings_total_ladder && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Innings Total Runs Ladder</span>
                <span className="text-[10px] font-mono text-[#FEE100]">
                  Proj: {mm.innings_total_ladder.projected_total}
                </span>
              </div>
              <div className="space-y-1.5">
                {mm.innings_total_ladder.lines.map((ln) => (
                  <div
                    key={ln.line}
                    className="grid grid-cols-12 items-center gap-1.5 rounded-lg bg-[#141925] border border-[#2A2A32] px-2 py-1.5 text-[10px] font-mono"
                  >
                    <span className="col-span-2 text-slate-200 font-bold">{ln.line}</span>
                    <div className="col-span-5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-[#FEE100] whitespace-nowrap">O @{ln.over_odds.toFixed(2)}</span>
                      {renderAddBtn(`lad-o-${ln.line}`, 'Innings Total', `Over ${ln.line} Runs`, ln.over_prob, ln.over_odds)}
                    </div>
                    <div className="col-span-5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="text-sky-300 whitespace-nowrap">U @{ln.under_odds.toFixed(2)}</span>
                      {renderAddBtn(`lad-u-${ln.line}`, 'Innings Total', `Under ${ln.line} Runs`, ln.under_prob, ln.under_odds)}
                    </div>
                  </div>
                ))}
              </div>
              {mm.innings_total_ladder.recommendation && (
                <div className="text-[11px] text-slate-300 bg-[#131926] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
                  <strong className="text-[#FEE100]">Pick: {mm.innings_total_ladder.recommendation.pick}</strong>{' '}
                  <span className="text-slate-400">— {mm.innings_total_ladder.recommendation.reason}</span>
                </div>
              )}
            </div>
          )}

          {mm.session_overs && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">First 5 &amp; 10 Overs Sessions</span>
                <span className="text-[10px] font-mono text-amber-300">O/U + Even/Odd</span>
              </div>
              {[mm.session_overs.first_5, mm.session_overs.first_10].map((sess) => (
                <div key={sess.overs} className="rounded-lg bg-[#141925] border border-[#2A2A32] p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-white">First {sess.overs} Overs (Line {sess.line})</span>
                    <span className="font-mono text-sky-300">Proj {sess.expected_runs}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                    <div className="flex flex-wrap items-center justify-between gap-1 bg-[#0e121b] rounded px-2 py-1">
                      <span className="text-[#FEE100] whitespace-nowrap">O @{sess.over_odds.toFixed(2)}</span>
                      {renderAddBtn(`s${sess.overs}-o`, `First ${sess.overs} Ov`, `Over ${sess.line}`, sess.over_prob, sess.over_odds)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 bg-[#0e121b] rounded px-2 py-1">
                      <span className="text-sky-300 whitespace-nowrap">U @{sess.under_odds.toFixed(2)}</span>
                      {renderAddBtn(`s${sess.overs}-u`, `First ${sess.overs} Ov`, `Under ${sess.line}`, sess.under_prob, sess.under_odds)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 bg-[#0e121b] rounded px-2 py-1">
                      <span className="text-slate-300 whitespace-nowrap">Even @{sess.even_odds.toFixed(2)}</span>
                      {renderAddBtn(`s${sess.overs}-ev`, `First ${sess.overs} Ov E/O`, 'Even', sess.even_prob, sess.even_odds)}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 bg-[#0e121b] rounded px-2 py-1">
                      <span className="text-slate-300 whitespace-nowrap">Odd @{sess.odd_odds.toFixed(2)}</span>
                      {renderAddBtn(`s${sess.overs}-od`, `First ${sess.overs} Ov E/O`, 'Odd', sess.odd_prob, sess.odd_odds)}
                    </div>
                  </div>
                  {sess.recommendation && (
                    <div className="text-[10px] text-slate-400">
                      <strong className="text-[#FEE100]">Pick: {sess.recommendation.pick}</strong> — {sess.recommendation.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Player To Score Milestones & Individual Batter Props */}
        {mm.player_to_score.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#1e2433]">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#FEE100]" />
              Individual Batter Props (Milestones · Runs O/U · Even/Odd · Catch Out)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {mm.player_to_score.map((pm, idx) => {
                const isBestPlayer = pm.recommendation?.verdict === 'Recommended' || pm.recommendation?.verdict === 'Cleared';
                return (
                  <div
                    key={`${pm.player}-${idx}`}
                    className={`rounded-xl bg-[#0e121b] p-3 space-y-2 border ${
                      isBestPlayer ? 'border-[#FEE100]/50' : 'border-[#2A2A32]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{pm.player}</span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">{pm.current_score}</span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] text-sky-300 font-medium">{pm.market}</span>
                      {pm.recommendation && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            isBestPlayer
                              ? 'bg-[#FEE100]/20 text-[#FEE100]'
                              : pm.recommendation.verdict === 'Value Pick'
                                ? 'bg-amber-400/15 text-amber-300'
                                : 'bg-slate-700/40 text-slate-400'
                          }`}
                        >
                          {pm.recommendation.verdict}
                        </span>
                      )}
                    </div>
                    {pm.recommendation && (
                      <div className="text-[10px] text-slate-400 leading-snug">
                        {pm.recommendation.reason}
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-mono">
                        <strong className="text-[#FEE100]">{pm.prob}%</strong>{' '}
                        <span className="text-amber-300">@{pm.odds.toFixed(2)}</span>
                      </span>
                      {renderAddBtn(`pl-${idx}`, 'Player Milestone', `${pm.player} — ${pm.market}`, pm.prob, pm.odds)}
                    </div>
                    {pm.expected_runs !== undefined && (
                      <div className="flex items-center justify-between text-[10px] font-mono bg-[#141925] rounded px-2 py-1 text-slate-300">
                        <span>xR <strong className="text-[#FEE100]">{pm.expected_runs}</strong></span>
                        <span>4s/6s <strong className="text-sky-300">{pm.expected_fours ?? 0}/{pm.expected_sixes ?? 0}</strong></span>
                        <span>SR <strong className="text-amber-300">{pm.expected_sr ?? 100}</strong></span>
                      </div>
                    )}
                    {pm.line !== undefined && pm.over_odds !== undefined && pm.under_odds !== undefined && (
                      <div className="pt-2 border-t border-[#1e2433] space-y-1 text-[10px] font-mono">
                        <div className="flex items-center justify-between text-slate-300">
                          <span>Runs O/U {pm.line}</span>
                          <span>
                            <span className="text-[#FEE100]">O @{pm.over_odds.toFixed(2)}</span> ·{' '}
                            <span className="text-sky-300">U @{pm.under_odds.toFixed(2)}</span>
                          </span>
                        </div>
                        {pm.even_odds !== undefined && pm.odd_odds !== undefined && (
                          <div className="flex items-center justify-between text-slate-400">
                            <span>Runs E/O</span>
                            <span>Even @{pm.even_odds.toFixed(2)} · Odd @{pm.odd_odds.toFixed(2)}</span>
                          </div>
                        )}
                        {pm.caught_odds !== undefined && pm.not_caught_odds !== undefined && (
                          <div className="flex items-center justify-between text-slate-400">
                            <span>Catch Out</span>
                            <span>Caught @{pm.caught_odds.toFixed(2)} · No @{pm.not_caught_odds.toFixed(2)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Bowler Wicket-Taker Projections (Cricsheet / Beyond-Instinct Hazard Model) */}
        {mm.bowler_projections && mm.bowler_projections.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[#1e2433]">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-amber-300" />
              Bowler Wicket-Taker Projections (xW · 1+ Wkt · 2+ Wkts · Economy)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {mm.bowler_projections.map((bw, idx) => (
                <div
                  key={`${bw.player}-${idx}`}
                  className={`rounded-xl bg-[#0e121b] p-3 space-y-2 border ${
                    bw.verdict === 'Top Wicket Pick' ? 'border-[#FEE100]/50' : 'border-[#2A2A32]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white truncate">{bw.player}</span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{bw.current_figures}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-sky-300">xW: <strong>{bw.expected_wickets}</strong> · Econ {bw.expected_economy}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        bw.verdict === 'Top Wicket Pick'
                          ? 'bg-[#FEE100]/20 text-[#FEE100]'
                          : bw.verdict === 'Value Bowler'
                            ? 'bg-amber-400/15 text-amber-300'
                            : 'bg-slate-700/40 text-slate-400'
                      }`}
                    >
                      {bw.verdict}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">{bw.reason}</div>
                  <div className="pt-1 border-t border-[#1e2433] space-y-1 text-[10px] font-mono">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-300">1+ Wkt <strong className="text-[#FEE100]">{bw.one_plus_prob}%</strong> @{bw.one_plus_odds.toFixed(2)}</span>
                      {renderAddBtn(`bw1-${idx}`, 'Bowler 1+ Wicket', `${bw.player} — 1+ Wicket`, bw.one_plus_prob, bw.one_plus_odds)}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">2+ Wkts <strong className="text-sky-300">{bw.two_plus_prob}%</strong> @{bw.two_plus_odds.toFixed(2)}</span>
                      {renderAddBtn(`bw2-${idx}`, 'Bowler 2+ Wickets', `${bw.player} — 2+ Wickets`, bw.two_plus_prob, bw.two_plus_odds)}
                    </div>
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
