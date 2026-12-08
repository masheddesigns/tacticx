import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Check, ChevronRight, Flame, Plus, ShieldCheck, Trophy } from 'lucide-react';
import { useTennisMatches } from '../api/queries';
import { TennisMatchItem } from '../api/types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { MultiSportLedgerCard } from '../components/sports/MultiSportLedgerCard';
import { useSlipBuilder } from '../context/SlipBuilderContext';

export const TennisPage: React.FC = () => {
  const [tour, setTour] = useState<'all' | 'atp' | 'wta'>('all');
  const [viewTab, setViewTab] = useState<'matches' | 'ledger'>('matches');
  const { data, isLoading } = useTennisMatches({ tour });
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const matches = data?.matches || [];
  const liveMatches = matches.filter((m) => m.status === 'LIVE');
  const otherMatches = matches.filter((m) => m.status !== 'LIVE');

  const renderCard = (m: TennisMatchItem) => {
    const w = m.prediction.winner;
    const topRec = m.prediction.top_recommendations?.[0];
    const legId = `tn-card-${m.event_id}`;
    const added = hasLeg(legId);

    return (
      <div
        key={m.event_id}
        className="rounded-2xl border border-[#242938] bg-[#161922] hover:border-[#21e786]/40 transition-all p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-[#111520] border border-[#242938] font-mono text-amber-300 truncate">
            {m.league.short_name} · {m.tournament}
          </span>
          <span
            className={`px-2 py-0.5 rounded font-mono font-bold shrink-0 ${
              m.status === 'LIVE'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : m.status === 'FINISHED'
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-[#21e786]/15 text-[#21e786]'
            }`}
          >
            {m.status === 'LIVE' ? `● LIVE` : m.status_detail || m.status}
          </span>
        </div>

        <Link to={`/tennis/matches/${m.event_id}`} className="block space-y-2 group">
          {[m.home_team, m.away_team].map((pl, idx) => {
            const prob = idx === 0 ? w.home_prob : w.away_prob;
            const odds = idx === 0 ? w.home_odds : w.away_odds;
            return (
              <div key={pl.name} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {pl.logo && <img src={pl.logo} alt={pl.short_name} className="w-5 h-3.5 object-cover rounded-sm shrink-0" />}
                  <span className="text-sm font-bold text-white truncate group-hover:text-[#21e786] transition-colors">
                    {pl.name}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 font-mono text-xs shrink-0">
                  <span className="text-slate-300">
                    {prob}% <span className="text-amber-300">@{odds.toFixed(2)}</span>
                  </span>
                  {pl.sets.length > 0 && (
                    <span className="text-white font-bold">{pl.sets.join(' ')}</span>
                  )}
                </div>
              </div>
            );
          })}
        </Link>

        <div className="pt-2 border-t border-[#242938] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <span className="text-slate-400">
            {m.prediction.surface} · Exp {m.prediction.serve_metrics.expected_games} games
          </span>
          <div className="flex items-center gap-2">
            {topRec && m.status !== 'FINISHED' && (
              <button
                type="button"
                onClick={() =>
                  toggleLeg({
                    id: legId,
                    sport: 'tennis',
                    match_id: Number(m.event_id) || 0,
                    fixture: m.name,
                    league: m.league.short_name,
                    market: topRec.market,
                    pick: topRec.pick,
                    odds: topRec.odds,
                    probability: topRec.prob / 100,
                    ev_edge: `${topRec.prob}% Elo`,
                    kickoff_utc: m.start_time_utc,
                  })
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  added
                    ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
                    : 'bg-[#111520] text-slate-200 border-[#242938] hover:border-[#21e786]/40'
                }`}
              >
                {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>{added ? 'In Slip' : `${topRec.pick} @${topRec.odds.toFixed(2)}`}</span>
              </button>
            )}
            <Link to={`/tennis/matches/${m.event_id}`} className="inline-flex items-center gap-0.5 text-[#21e786] hover:underline">
              <span>Markets</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-[#21e786]" />
            <span>Tennis Intelligence &amp; Parimatch Markets</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            ATP · WTA · Grand Slams — Surface Elo, Hold/Break %, Set Betting, Total Games &amp; Tiebreak Props
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewTab('matches')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              viewTab === 'matches'
                ? 'bg-[#21e786]/15 text-[#21e786] border-[#21e786]/40'
                : 'bg-[#111520] text-slate-300 border-[#242938]'
            }`}
          >
            Matches ({matches.length})
          </button>
          <button
            type="button"
            onClick={() => setViewTab('ledger')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              viewTab === 'ledger'
                ? 'bg-[#21e786]/15 text-[#21e786] border-[#21e786]/40'
                : 'bg-[#111520] text-slate-300 border-[#242938]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Recorded Ledger</span>
          </button>
        </div>
      </div>

      {viewTab === 'matches' && (
        <>
          <div className="flex items-center gap-2">
            {(['all', 'atp', 'wta'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTour(t)}
                className={`px-3 py-1 rounded-lg text-xs font-mono uppercase border transition-colors ${
                  tour === t
                    ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                    : 'bg-[#111520] text-slate-400 border-[#242938] hover:text-white'
                }`}
              >
                {t === 'all' ? 'All Tours' : t}
              </button>
            ))}
          </div>

          {isLoading ? (
            <LoadingSpinner label="Syncing live ATP & WTA Tennis draws..." />
          ) : matches.length === 0 ? (
            <div className="rounded-2xl border border-[#242938] bg-[#161922] p-8 text-center text-sm text-slate-400">
              No active ATP/WTA matches on the current slate.
            </div>
          ) : (
            <div className="space-y-6">
              {liveMatches.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                    <Flame className="w-4 h-4" />
                    <span>Live On Court ({liveMatches.length})</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {liveMatches.map(renderCard)}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#21e786]">
                  <Activity className="w-4 h-4" />
                  <span>Scheduled &amp; Recent Matches ({otherMatches.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {otherMatches.map(renderCard)}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {viewTab === 'ledger' && <MultiSportLedgerCard sport="tennis" title="Tennis Recorded Matches & Settlement Ledger" />}
    </div>
  );
};
