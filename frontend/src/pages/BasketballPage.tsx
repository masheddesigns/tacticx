import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Calendar, Check, ChevronRight, Flame, Plus, Trophy } from 'lucide-react';
import {
  useBasketballMatches,
  useBasketballStandings,
  useBasketballTournaments,
} from '../api/queries';
import { BasketballMatchItem } from '../api/types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useSlipBuilder } from '../context/SlipBuilderContext';

function formatIstDate(offsetDays: number): { dateStr: string; label: string; sub: string } {
  const now = new Date();
  const istNow = new Date(now.getTime() + 5.5 * 3600 * 1000 + offsetDays * 86400 * 1000);
  const dateStr = istNow.toISOString().slice(0, 10);
  const day = istNow.getUTCDate();
  const mon = istNow.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const label = offsetDays === -1 ? 'Yesterday' : offsetDays === 0 ? 'Today' : 'Tomorrow';
  return { dateStr, label, sub: `${day} ${mon}` };
}

export const BasketballPage: React.FC = () => {
  const [dateOffset, setDateOffset] = useState<number>(0);
  const [leagueFilter, setLeagueFilter] = useState<string>('all');
  const [viewTab, setViewTab] = useState<'fixtures' | 'standings' | 'tournaments'>('fixtures');
  const [standingsSlug, setStandingsSlug] = useState<string>('nba');

  const dateTabs = useMemo(() => [formatIstDate(-1), formatIstDate(0), formatIstDate(1)], []);
  const activeDate = dateTabs.find((d) => (d.label === 'Yesterday' ? -1 : d.label === 'Today' ? 0 : 1) === dateOffset) || dateTabs[1];

  const { data: tourneyData } = useBasketballTournaments();
  const { data: matchesData, isLoading } = useBasketballMatches({
    league: leagueFilter,
    date: activeDate.dateStr,
    tz: 'IST',
  });
  const { data: standingsData, isLoading: standingsLoading } = useBasketballStandings(standingsSlug);
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const matches = matchesData?.matches || [];
  const liveMatches = matches.filter((m) => m.status === 'LIVE');
  const otherMatches = matches.filter((m) => m.status !== 'LIVE');

  const renderMatchCard = (m: BasketballMatchItem) => {
    const ml = m.prediction.moneyline;
    const ps = m.prediction.projected_score;
    const topRec = m.prediction.top_recommendations?.[0];
    const legId = `bb-card-${m.event_id}-${topRec?.slip_key || 'ml'}`;
    const added = hasLeg(legId);

    return (
      <div
        key={m.event_id}
        className="rounded-2xl border border-[#242938] bg-[#161922] hover:border-[#21e786]/40 transition-all p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-[#111520] border border-[#242938] font-mono text-amber-300">
            {m.league.short_name}
          </span>
          <span
            className={`px-2 py-0.5 rounded font-mono font-bold ${
              m.status === 'LIVE'
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : m.status === 'FINISHED'
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-[#21e786]/15 text-[#21e786]'
            }`}
          >
            {m.status === 'LIVE' ? `● LIVE · ${m.status_detail}` : m.status_detail || m.status}
          </span>
        </div>

        <Link to={`/basketball/matches/${m.event_id}`} className="block space-y-2 group">
          {[m.away_team, m.home_team].map((tm, i) => {
            const prob = i === 0 ? ml.away_prob : ml.home_prob;
            const odds = i === 0 ? ml.away_odds : ml.home_odds;
            return (
              <div key={tm.name} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {tm.logo ? (
                    <img src={tm.logo} alt={tm.short_name} className="w-6 h-6 object-contain shrink-0" />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-[#242938] flex items-center justify-center text-[10px] font-bold text-slate-300">
                      {tm.short_name}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate group-hover:text-[#21e786] transition-colors">
                      {tm.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">{tm.record || (i === 0 ? 'Away' : 'Home')}</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono">
                  <span className="text-xs text-slate-300">
                    {prob}% <span className="text-amber-300">@{odds.toFixed(2)}</span>
                  </span>
                  {tm.score !== null && (
                    <span className="text-base font-extrabold text-white w-8 text-right">{tm.score}</span>
                  )}
                </div>
              </div>
            );
          })}
        </Link>

        <div className="pt-2 border-t border-[#242938] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="text-slate-400">
            Handicap <strong className="text-sky-300">{ps.spread > 0 ? `+${ps.spread}` : ps.spread}</strong> · Total{' '}
            <strong className="text-[#21e786]">{ps.total_line}</strong> (Proj {ps.total})
          </div>
          <div className="flex items-center gap-2">
            {topRec && m.status !== 'FINISHED' && (
              <button
                type="button"
                onClick={() =>
                  toggleLeg({
                    id: legId,
                    sport: 'basketball',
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
            <Link
              to={`/basketball/matches/${m.event_id}`}
              className="inline-flex items-center gap-0.5 text-[#21e786] hover:underline"
            >
              <span>Props</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-[#21e786]" />
            <span>Basketball Intelligence &amp; Parimatch Markets</span>
          </h1>
            <p className="text-xs text-slate-400 mt-1">
              NBA · EuroLeague · FIBA · NCAA · WNBA — Winner (incl. OT), Handicap, Total, Quarters &amp; Player Statistics (IST)
            </p>
        </div>

        {/* Date Switcher */}
        <div className="flex items-center gap-1.5 bg-[#111520] border border-[#242938] rounded-xl p-1">
          <Calendar className="w-3.5 h-3.5 text-slate-400 ml-2" />
          {dateTabs.map((dt, idx) => {
            const off = idx - 1;
            const active = dateOffset === off;
            return (
              <button
                key={dt.dateStr}
                type="button"
                onClick={() => setDateOffset(off)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  active ? 'bg-[#21e786] text-[#090d14]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {dt.label} <span className="opacity-75 font-mono text-[10px]">{dt.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs & League Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {[
            { id: 'fixtures', label: `Fixtures & Picks (${matches.length})` },
            { id: 'standings', label: 'Standings' },
            { id: 'tournaments', label: 'Tournaments' },
          ].map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => setViewTab(tb.id as 'fixtures' | 'standings' | 'tournaments')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                viewTab === tb.id
                  ? 'bg-[#21e786]/15 text-[#21e786] border-[#21e786]/40'
                  : 'bg-[#111520] text-slate-300 border-[#242938] hover:text-white'
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[{ key: 'all', short_name: 'All Leagues' }, ...(tourneyData?.tournaments || [])].map((lg) => (
            <button
              key={lg.key}
              type="button"
              onClick={() => setLeagueFilter(lg.key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                leagueFilter === lg.key
                  ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                  : 'bg-[#111520] text-slate-400 border-[#242938] hover:text-white'
              }`}
            >
              {lg.short_name}
            </button>
          ))}
        </div>
      </div>

      {viewTab === 'fixtures' && (
        <div className="space-y-6">
          {isLoading ? (
            <LoadingSpinner label="Syncing live NBA, EuroLeague, FIBA & NCAA basketball fixtures..." />
          ) : matches.length === 0 ? (
            <div className="rounded-2xl border border-[#242938] bg-[#161922] p-8 text-center text-sm text-slate-400">
              No scheduled Basketball fixtures for {activeDate.dateStr} ({activeDate.label}) in the selected league filter.
            </div>
          ) : (
            <>
              {liveMatches.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                    <Flame className="w-4 h-4" />
                    <span>Live Games Now ({liveMatches.length})</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {liveMatches.map(renderMatchCard)}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#21e786]">
                  <Activity className="w-4 h-4" />
                  <span>{activeDate.label} Slate &amp; Predictions ({otherMatches.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {otherMatches.map(renderMatchCard)}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {viewTab === 'standings' && (
        <div className="rounded-2xl border border-[#242938] bg-[#161922] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">League Standings</h2>
            <div className="flex items-center gap-1.5">
              {[
                { slug: 'nba', label: 'NBA' },
                { slug: 'wnba', label: 'WNBA' },
                { slug: 'mens-college-basketball', label: 'NCAA' },
              ].map((s) => (
                <button
                  key={s.slug}
                  type="button"
                  onClick={() => setStandingsSlug(s.slug)}
                  className={`px-2.5 py-1 rounded text-xs font-mono border ${
                    standingsSlug === s.slug
                      ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
                      : 'bg-[#111520] text-slate-400 border-[#242938]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          {standingsLoading ? (
            <LoadingSpinner label="Loading standings..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#242938] text-[10px] uppercase text-slate-400 bg-[#111520]">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Team</th>
                    <th className="py-2 px-2">Conf</th>
                    <th className="py-2 px-2 text-center">W</th>
                    <th className="py-2 px-2 text-center">L</th>
                    <th className="py-2 px-2 text-right">PCT</th>
                    <th className="py-2 px-3 text-right">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2433]">
                  {(standingsData?.standings || []).slice(0, 30).map((row, idx) => (
                    <tr key={`${row.team_name}-${idx}`} className="hover:bg-[#1a1f2e]">
                      <td className="py-2 px-3 font-mono text-slate-400">{row.rank}</td>
                      <td className="py-2 px-3 font-semibold text-white flex items-center gap-2">
                        {row.logo && <img src={row.logo} alt={row.short_name} className="w-4 h-4 object-contain" />}
                        <span>{row.team_name}</span>
                      </td>
                      <td className="py-2 px-2 text-[10px] text-slate-400">{row.group}</td>
                      <td className="py-2 px-2 text-center font-mono text-emerald-400">{row.wins}</td>
                      <td className="py-2 px-2 text-center font-mono text-rose-400">{row.losses}</td>
                      <td className="py-2 px-2 text-right font-mono text-[#21e786]">{row.win_pct}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-300">{row.streak}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {viewTab === 'tournaments' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(tourneyData?.tournaments || []).map((t) => (
            <div key={t.key} className="rounded-2xl border border-[#242938] bg-[#161922] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{t.name}</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#21e786]/15 text-[#21e786]">
                  {t.short_name}
                </span>
              </div>
              <div className="text-xs text-slate-400">
                Region: {t.region} · Tier: {t.tier.toUpperCase()}
              </div>
              <button
                type="button"
                onClick={() => {
                  setLeagueFilter(t.key);
                  setViewTab('fixtures');
                }}
                className="text-xs text-[#21e786] font-semibold hover:underline"
              >
                View {t.short_name} Fixtures →
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
