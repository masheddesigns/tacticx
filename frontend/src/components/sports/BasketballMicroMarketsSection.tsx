import React from 'react';
import { Activity, BarChart3, Check, Flame, Plus, Target, UserCheck, Zap } from 'lucide-react';
import { BasketballMatchItem } from '../../api/types';
import { useSlipBuilder } from '../../context/SlipBuilderContext';

interface BasketballMicroMarketsSectionProps {
  match: BasketballMatchItem;
}

export const BasketballMicroMarketsSection: React.FC<BasketballMicroMarketsSectionProps> = ({ match }) => {
  const { toggleLeg, hasLeg } = useSlipBuilder();
  const pred = match.prediction;
  const mm = pred.micromarkets;
  const isFinished = match.status === 'FINISHED';

  const renderAddBtn = (key: string, market: string, pick: string, prob: number, odds: number) => {
    if (isFinished) return null;
    const legId = `bb-${match.event_id}-${key}`;
    const added = hasLeg(legId);
    return (
      <button
        type="button"
        onClick={() =>
          toggleLeg({
            id: legId,
            sport: 'basketball',
            match_id: Number(match.event_id) || 0,
            fixture: match.name,
            league: match.league.short_name,
            market,
            pick,
            odds,
            probability: prob / 100,
            ev_edge: `${prob}% Elo`,
            kickoff_utc: match.start_time_utc,
          })
        }
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors shrink-0 ${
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

  const ff = pred.four_factors;

  return (
    <div className="space-y-5">
      {/* 1. Dean Oliver's Four Factors + Quarter Projections */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#21e786]" />
            <h2 className="text-sm font-bold text-white">Four Factors &amp; Quarter Pace Visualizations</h2>
          </div>
          <span className="text-[10px] font-mono text-slate-400">{pred.engine}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Four Factors Bars */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#21e786]">{match.home_team.short_name}</span>
              <span className="text-slate-300">Dean Oliver&apos;s Four Factors</span>
              <span className="text-sky-300">{match.away_team.short_name}</span>
            </div>
            {[
              { label: 'eFG% (Shooting)', h: ff.home.efg_pct, a: ff.away.efg_pct, suffix: '%' },
              { label: 'ORB% (Off. Rebound)', h: ff.home.orb_pct, a: ff.away.orb_pct, suffix: '%' },
              { label: 'FTR (Free Throw Rate)', h: ff.home.ftr, a: ff.away.ftr, suffix: '%' },
              { label: 'TOV% (Lower Better)', h: ff.home.tov_pct, a: ff.away.tov_pct, suffix: '%' },
              { label: 'Possession Pace', h: ff.home.pace, a: ff.away.pace, suffix: '' },
            ].map((row) => {
              const total = Math.max(1, row.h + row.a);
              const hPct = (row.h / total) * 100;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#21e786] font-bold">{row.h}{row.suffix}</span>
                    <span className="text-slate-400 font-sans">{row.label}</span>
                    <span className="text-sky-300 font-bold">{row.a}{row.suffix}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
                    <div className="h-full bg-[#21e786]" style={{ width: `${hPct}%` }} />
                    <div className="h-full bg-sky-400" style={{ width: `${100 - hPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quarter-by-Quarter Scoring & Markets */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
              <span className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-sky-400" />
                Quarter Scoring &amp; Parimatch Q1–Q4 Lines
              </span>
              <span className="text-[10px] font-mono text-slate-400">O/U &amp; Quarter Winner</span>
            </div>
            <div className="space-y-2">
              {mm.quarters.map((q) => (
                <div
                  key={q.label}
                  className="rounded-lg bg-[#141925] border border-[#242938] p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                >
                  <div>
                    <div className="font-bold text-white">
                      {q.label}: {match.home_team.short_name} {q.home_proj} – {q.away_proj} {match.away_team.short_name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Total O/U {q.total_line}: <span className="text-[#21e786]">O @{q.over_odds.toFixed(2)}</span> ·{' '}
                      <span className="text-sky-300">U @{q.under_odds.toFixed(2)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {renderAddBtn(`q-${q.label}-o`, `${q.label} Total`, `${q.label} Over ${q.total_line}`, q.over_prob, q.over_odds)}
                    {renderAddBtn(`q-${q.label}-w`, `${q.label} Winner`, `${q.label} ${q.home_win_prob >= q.away_win_prob ? match.home_team.short_name : match.away_team.short_name}`, Math.max(q.home_win_prob, q.away_win_prob), q.home_win_prob >= q.away_win_prob ? q.home_win_odds : q.away_win_odds)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Top Recommended Micro-Bets & Parimatch Ladders */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-300" />
            <h2 className="text-sm font-bold text-white">
              Parimatch Markets · Handicap, Total, Race To &amp; Even/Odd
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">Winner (incl. OT) · Handicap · Total · Quarters</span>
        </div>

        {/* Top 3 Recommendations */}
        <div className="rounded-xl border border-[#21e786]/30 bg-[#0d1a16] p-3.5 grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {pred.top_recommendations.map((rec) => (
            <div
              key={rec.slip_key}
              className="rounded-lg border border-[#21e786]/25 bg-[#111922] p-2.5 flex flex-col justify-between gap-2"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-slate-400">{rec.market}</span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#21e786]/20 text-[#21e786]">
                    {rec.confidence}
                  </span>
                </div>
                <div className="text-xs font-bold text-white">{rec.pick}</div>
                <div className="text-[10px] text-slate-400">{rec.reason}</div>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-[#1e2636]">
                <span className="text-xs font-mono">
                  <strong className="text-[#21e786]">{rec.prob}%</strong>{' '}
                  <span className="text-amber-300">@{rec.odds.toFixed(2)}</span>
                </span>
                {renderAddBtn(rec.slip_key, rec.market, rec.pick, rec.prob, rec.odds)}
              </div>
            </div>
          ))}
        </div>

        {/* Spread Ladder + Totals Ladder + Race To / Odd-Even */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Point Spread Ladder */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[#21e786]" />
                Handicap (incl. OT)
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                Proj: {pred.projected_score.spread > 0 ? `+${pred.projected_score.spread}` : pred.projected_score.spread}
              </span>
            </div>
            <div className="space-y-1.5">
              {mm.spread_ladder.map((sp) => (
                <div
                  key={sp.home_line}
                  className="grid grid-cols-12 items-center gap-1 rounded-lg bg-[#141925] border border-[#242938] px-2 py-1.5 text-[10px] font-mono"
                >
                  <span className="col-span-2 font-bold text-slate-200">{sp.home_line > 0 ? `+${sp.home_line}` : sp.home_line}</span>
                  <div className="col-span-5 flex items-center justify-between gap-1">
                    <span className="text-[#21e786]">{match.home_team.short_name} @{sp.home_odds.toFixed(2)}</span>
                    {renderAddBtn(`sp-h-${sp.home_line}`, 'Point Spread', `${match.home_team.short_name} ${sp.home_line > 0 ? `+${sp.home_line}` : sp.home_line}`, sp.home_prob, sp.home_odds)}
                  </div>
                  <div className="col-span-5 flex items-center justify-between gap-1">
                    <span className="text-sky-300">{match.away_team.short_name} @{sp.away_odds.toFixed(2)}</span>
                    {renderAddBtn(`sp-a-${sp.away_line}`, 'Point Spread', `${match.away_team.short_name} ${sp.away_line > 0 ? `+${sp.away_line}` : sp.away_line}`, sp.away_prob, sp.away_odds)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Total Points Ladder */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Total (incl. OT)</span>
              <span className="text-[10px] font-mono text-[#21e786]">Proj: {pred.projected_score.total}</span>
            </div>
            <div className="space-y-1.5">
              {mm.totals_ladder.map((tl) => (
                <div
                  key={tl.line}
                  className="grid grid-cols-12 items-center gap-1 rounded-lg bg-[#141925] border border-[#242938] px-2 py-1.5 text-[10px] font-mono"
                >
                  <span className="col-span-2 font-bold text-slate-200">{tl.line}</span>
                  <div className="col-span-5 flex items-center justify-between gap-1">
                    <span className="text-[#21e786]">O @{tl.over_odds.toFixed(2)}</span>
                    {renderAddBtn(`tot-o-${tl.line}`, 'Total Points', `Over ${tl.line}`, tl.over_prob, tl.over_odds)}
                  </div>
                  <div className="col-span-5 flex items-center justify-between gap-1">
                    <span className="text-sky-300">U @{tl.under_odds.toFixed(2)}</span>
                    {renderAddBtn(`tot-u-${tl.line}`, 'Total Points', `Under ${tl.line}`, tl.under_prob, tl.under_odds)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Race To 20/40/60 & Odd/Even */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-3">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              Race To Points &amp; Total. Even / Odd
            </div>
            <div className="space-y-1.5">
              {mm.race_to.map((rt) => (
                <div
                  key={rt.target}
                  className="flex items-center justify-between rounded-lg bg-[#141925] border border-[#242938] px-2.5 py-1.5 text-[10px] font-mono"
                >
                  <span className="text-slate-200 font-bold">Race to {rt.target}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#21e786]">{match.home_team.short_name} @{rt.home_odds.toFixed(2)}</span>
                    {renderAddBtn(`rt-h-${rt.target}`, `Race to ${rt.target}`, `${match.home_team.short_name} First to ${rt.target}`, rt.home_prob, rt.home_odds)}
                    <span className="text-sky-300">{match.away_team.short_name} @{rt.away_odds.toFixed(2)}</span>
                    {renderAddBtn(`rt-a-${rt.target}`, `Race to ${rt.target}`, `${match.away_team.short_name} First to ${rt.target}`, rt.away_prob, rt.away_odds)}
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1e2433]">
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2 flex items-center justify-between text-[10px] font-mono">
                <span>Odd <strong className="text-[#21e786]">{mm.odd_even.odd_prob}%</strong> @{mm.odd_even.odd_odds.toFixed(2)}</span>
                {renderAddBtn('oe-odd', 'Total Odd/Even', 'Total Points Odd', mm.odd_even.odd_prob, mm.odd_even.odd_odds)}
              </div>
              <div className="rounded-lg bg-[#141925] border border-[#242938] p-2 flex items-center justify-between text-[10px] font-mono">
                <span>Even <strong className="text-sky-300">{mm.odd_even.even_prob}%</strong> @{mm.odd_even.even_odds.toFixed(2)}</span>
                {renderAddBtn('oe-even', 'Total Odd/Even', 'Total Points Even', mm.odd_even.even_prob, mm.odd_even.even_odds)}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Player Props: Points, Rebounds, Assists, PRA & 3PM */}
        {mm.player_props.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-[#1e2433]">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#21e786]" />
              Player Statistics (Points · Rebounds · Assists · P+R+A · 3-Pointers Made)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {mm.player_props.map((pp, idx) => (
                <div
                  key={`${pp.player}-${idx}`}
                  className={`rounded-xl bg-[#0e121b] p-3 space-y-2 border ${
                    pp.verdict === 'Top Prop Pick' ? 'border-[#21e786]/50' : 'border-[#242938]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-white truncate">{pp.player}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                        pp.verdict === 'Top Prop Pick'
                          ? 'bg-[#21e786]/20 text-[#21e786]'
                          : pp.verdict === 'Value Over'
                            ? 'bg-amber-400/15 text-amber-300'
                            : 'bg-slate-700/40 text-slate-400'
                      }`}
                    >
                      {pp.verdict}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {pp.team} · {pp.pos} {pp.live_pts !== null ? `· Live ${pp.live_pts} pts` : ''}
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-center text-[10px] font-mono bg-[#141925] rounded p-1.5">
                    <div><div className="text-slate-500">PTS</div><strong className="text-[#21e786]">{pp.proj_pts}</strong></div>
                    <div><div className="text-slate-500">REB</div><strong className="text-sky-300">{pp.proj_reb}</strong></div>
                    <div><div className="text-slate-500">AST</div><strong className="text-amber-300">{pp.proj_ast}</strong></div>
                    <div><div className="text-slate-500">3PM</div><strong className="text-white">{pp.proj_3pm}</strong></div>
                  </div>
                  <div className="space-y-1 text-[10px] font-mono pt-1 border-t border-[#1e2433]">
                    <div className="flex items-center justify-between">
                      <span>Pts O {pp.pts_line} <strong className="text-[#21e786]">{pp.pts_over_prob}%</strong> @{pp.pts_over_odds.toFixed(2)}</span>
                      {renderAddBtn(`pp-pts-${idx}`, 'Player Points', `${pp.player} Over ${pp.pts_line} Pts`, pp.pts_over_prob, pp.pts_over_odds)}
                    </div>
                    <div className="flex items-center justify-between">
                      <span>PRA O {pp.pra_line} <strong className="text-sky-300">{pp.pra_over_prob}%</strong> @{pp.pra_over_odds.toFixed(2)}</span>
                      {renderAddBtn(`pp-pra-${idx}`, 'Player PRA', `${pp.player} Over ${pp.pra_line} PRA`, pp.pra_over_prob, pp.pra_over_odds)}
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
