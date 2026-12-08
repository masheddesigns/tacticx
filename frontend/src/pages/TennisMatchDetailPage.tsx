import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Flame, Plus, Target, Zap } from 'lucide-react';
import { useTennisMatchDetail } from '../api/queries';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorCard } from '../components/common/ErrorCard';
import { useSlipBuilder } from '../context/SlipBuilderContext';

export const TennisMatchDetailPage: React.FC = () => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const { data: m, isLoading, error } = useTennisMatchDetail(eventId);
  const { toggleLeg, hasLeg } = useSlipBuilder();

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <LoadingSpinner label="Assembling Tennis Surface Elo, Hold/Break & Set Markets..." />
      </div>
    );
  }

  if (error || !m) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10">
        <ErrorCard message="Tennis match not found." />
      </div>
    );
  }

  const pred = m.prediction;
  const mm = pred.micromarkets;
  const isFinished = m.status === 'FINISHED';

  const renderAddBtn = (key: string, market: string, pick: string, prob: number, odds: number) => {
    if (isFinished) return null;
    const legId = `tn-${m.event_id}-${key}`;
    const added = hasLeg(legId);
    return (
      <button
        type="button"
        onClick={() =>
          toggleLeg({
            id: legId,
            sport: 'tennis',
            match_id: Number(m.event_id) || 0,
            fixture: m.name,
            league: m.league.short_name,
            market,
            pick,
            odds,
            probability: prob / 100,
            ev_edge: `${prob}% Surface Elo`,
            kickoff_utc: m.start_time_utc,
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/tennis" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Tennis</span>
        </Link>
        <span className="text-[11px] font-mono text-slate-400">
          {m.tournament} · {m.round} · {pred.surface}
        </span>
      </div>

      {/* Match Header */}
      <section className="rounded-2xl border border-[#242938] bg-[#161922] p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <div>
            <div className="text-lg font-extrabold text-white">{m.home_team.name}</div>
            <div className="text-xs font-mono text-[#21e786]">
              Winner {pred.winner.home_prob}% (@{pred.winner.home_odds.toFixed(2)}) · Hold {pred.serve_metrics.home_hold_pct}%
            </div>
          </div>
          <div className="text-center font-mono">
            <div className="text-xs text-amber-300 font-bold">{m.status_detail || m.status}</div>
            <div className="text-sm text-slate-300">Projected {pred.serve_metrics.expected_games} Total Games</div>
          </div>
          <div className="md:text-right">
            <div className="text-lg font-extrabold text-white">{m.away_team.name}</div>
            <div className="text-xs font-mono text-sky-300">
              Winner {pred.winner.away_prob}% (@{pred.winner.away_odds.toFixed(2)}) · Hold {pred.serve_metrics.away_hold_pct}%
            </div>
          </div>
        </div>
      </section>

      {/* Top Recommendations */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-white flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-300" />
            Parimatch Tennis Markets &amp; Top Picks
          </span>
          <span className="text-[10px] font-mono text-slate-400">{pred.engine}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {pred.top_recommendations.map((rec) => (
            <div key={rec.slip_key} className="rounded-xl border border-[#21e786]/30 bg-[#0d1a16] p-3 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-slate-400 uppercase">{rec.market}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#21e786]/20 text-[#21e786] font-bold">{rec.confidence}</span>
              </div>
              <div className="text-xs font-bold text-white">{rec.pick}</div>
              <div className="text-[10px] text-slate-400">{rec.reason}</div>
              <div className="flex items-center justify-between pt-1 border-t border-[#1e2c26] font-mono text-xs">
                <span>
                  <strong className="text-[#21e786]">{rec.prob}%</strong> <span className="text-amber-300">@{rec.odds.toFixed(2)}</span>
                </span>
                {renderAddBtn(rec.slip_key, rec.market, rec.pick, rec.prob, rec.odds)}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Set Betting */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2.5">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#21e786]" />
              Correct Score (Sets)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {mm.set_scores.map((sc) => (
                <div key={sc.score} className="rounded-lg bg-[#141925] border border-[#242938] p-2 flex items-center justify-between text-[11px] font-mono">
                  <div>
                    <div className="font-bold text-white">{sc.score}</div>
                    <div className="text-[10px] text-[#21e786]">{sc.prob}% @{sc.odds.toFixed(2)}</div>
                  </div>
                  {renderAddBtn(`cs-${sc.score}`, 'Correct Score (Sets)', `${sc.score}`, sc.prob, sc.odds)}
                </div>
              ))}
            </div>
          </div>

          {/* Total Games Ladder */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2.5">
            <div className="text-xs font-bold text-white">Total Games (Over / Under)</div>
            <div className="space-y-1.5">
              {mm.games_ladder.map((gl) => (
                <div key={gl.line} className="grid grid-cols-12 items-center gap-1 rounded-lg bg-[#141925] border border-[#242938] px-2 py-1.5 text-[10px] font-mono">
                  <span className="col-span-2 font-bold text-white">{gl.line}</span>
                  <div className="col-span-5 flex items-center justify-between">
                    <span className="text-[#21e786]">O @{gl.over_odds.toFixed(2)}</span>
                    {renderAddBtn(`go-${gl.line}`, 'Total Games', `Over ${gl.line} Games`, gl.over_prob, gl.over_odds)}
                  </div>
                  <div className="col-span-5 flex items-center justify-between">
                    <span className="text-sky-300">U @{gl.under_odds.toFixed(2)}</span>
                    {renderAddBtn(`gu-${gl.line}`, 'Total Games', `Under ${gl.line} Games`, gl.under_prob, gl.under_odds)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tiebreak, Set 1 Winner & Odd/Even Games */}
          <div className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2.5">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              Set 1 Winner · Tiebreak · Even/Odd
            </div>
            <div className="space-y-1.5 text-[10px] font-mono">
              <div className="flex items-center justify-between rounded bg-[#141925] border border-[#242938] px-2.5 py-1.5">
                <span>1st Set: {m.home_team.short_name} ({mm.set1_winner.home_prob}%)</span>
                {renderAddBtn('s1-h', '1st Set Winner', `${m.home_team.name} 1st Set`, mm.set1_winner.home_prob, mm.set1_winner.home_odds)}
              </div>
              <div className="flex items-center justify-between rounded bg-[#141925] border border-[#242938] px-2.5 py-1.5">
                <span>Tiebreak Yes: <strong className="text-[#21e786]">{mm.tiebreak.yes_prob}%</strong> @{mm.tiebreak.yes_odds.toFixed(2)}</span>
                {renderAddBtn('tb-yes', 'Tiebreak in Match', 'Tiebreak: Yes', mm.tiebreak.yes_prob, mm.tiebreak.yes_odds)}
              </div>
              <div className="flex items-center justify-between rounded bg-[#141925] border border-[#242938] px-2.5 py-1.5">
                <span>Total Games Odd: <strong className="text-sky-300">{mm.odd_even_games.odd_prob}%</strong> @{mm.odd_even_games.odd_odds.toFixed(2)}</span>
                {renderAddBtn('tg-odd', 'Total Games E/O', 'Total Games Odd', mm.odd_even_games.odd_prob, mm.odd_even_games.odd_odds)}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
