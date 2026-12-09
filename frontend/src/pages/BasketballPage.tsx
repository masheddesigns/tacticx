import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Check,
  ChevronRight,
  Flame,
  Plus,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  useBasketballMatches,
  useBasketballStandings,
  useBasketballTournaments,
} from '../api/queries';
import { BasketballMatchItem } from '../api/types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DateSliderTabs } from '../components/matches/DateSliderTabs';
import { BasketballSlipsSection } from '../components/sports/BasketballSlipsSection';
import { MultiSportLedgerCard } from '../components/sports/MultiSportLedgerCard';
import {
  TxBadge,
  TxCard,
  TxEmptyState,
  TxSearchInput,
  TxSectionHeader,
  TxTabBar,
} from '../components/ui/DesignSystem';
import { useSlipBuilder } from '../context/SlipBuilderContext';
import { useTimeZone } from '../context/TimeZoneContext';
import { formatKickoffClock, getTodayString } from '../lib/utils';

type BasketballViewTab = 'fixtures' | 'slips' | 'standings' | 'tournaments' | 'ledger';
type StatusFilter = 'all' | 'LIVE' | 'SCHEDULED' | 'FINISHED';

export const BasketballPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { timeZone, setTimeZone } = useTimeZone();
  const todayStr = useMemo(() => getTodayString(timeZone), [timeZone]);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(() =>
    getTodayString(timeZone),
  );
  const [monthMode, setMonthMode] = useState<boolean>(false);

  const [viewTab, setViewTab] = useState<BasketballViewTab>(() => {
    const t = searchParams.get('tab');
    return t === 'slips' || t === 'standings' || t === 'tournaments' || t === 'ledger' ? t : 'fixtures';
  });
  const [leagueFilter, setLeagueFilter] = useState<string>(
    () => searchParams.get('league') || 'all',
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [standingsSlug, setStandingsSlug] = useState<string>('nba');

  useEffect(() => {
    const t = searchParams.get('tab');
    const lg = searchParams.get('league');
    setViewTab(t === 'slips' || t === 'standings' || t === 'tournaments' || t === 'ledger' ? t : 'fixtures');
    if (lg) setLeagueFilter(lg);
    else if (!t) setLeagueFilter('all');
  }, [searchParams]);

  const switchTab = (nextTab: BasketballViewTab) => {
    setViewTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'fixtures') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const updateLeague = (nextLeague: string) => {
    setLeagueFilter(nextLeague);
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (nextLeague === 'all') next.delete('league');
    else next.set('league', nextLeague);
    setSearchParams(next, { replace: true });
  };

  const activeMonth = useMemo(() => (selectedDate || todayStr).slice(0, 7), [selectedDate, todayStr]);
  const { data: tourneyData } = useBasketballTournaments();
  const { data: matchesData, isLoading } = useBasketballMatches({
    league: leagueFilter,
    date: monthMode ? undefined : (selectedDate || todayStr),
    tz: timeZone === 'local' ? 'UTC' : timeZone,
    scope: monthMode ? 'month' : 'day',
    month: monthMode ? activeMonth : undefined,
  });
  const { data: standingsData, isLoading: standingsLoading } =
    useBasketballStandings(standingsSlug);
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const rawMatches = matchesData?.matches || [];
  const filteredMatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rawMatches.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.home_team.name} ${m.away_team.name} ${m.league.name} ${m.league.short_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rawMatches, statusFilter, search]);

  const liveMatches = filteredMatches.filter((m) => m.status === 'LIVE');
  const otherMatches = filteredMatches.filter((m) => m.status !== 'LIVE');

  const renderMatchCard = (m: BasketballMatchItem) => {
    const ml = m.prediction.moneyline;
    const ps = m.prediction.projected_score;
    const topRec = m.prediction.top_recommendations?.[0];
    const legId = `bb-card-${m.event_id}-${topRec?.slip_key || 'ml'}`;
    const added = hasLeg(legId);

    return (
      <TxCard key={m.event_id} variant="interactive" className="space-y-3">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <TxBadge tone="warning">{m.league.short_name}</TxBadge>
            <span className="font-mono text-[10px] text-slate-400 truncate">
              {formatKickoffClock(m.start_time_utc, timeZone)}
            </span>
          </div>
          <TxBadge
            tone={
              m.status === 'LIVE' ? 'live' : m.status === 'FINISHED' ? 'neutral' : 'accent'
            }
          >
            {m.status === 'LIVE' ? `● LIVE · ${m.status_detail}` : m.status_detail || m.status}
          </TxBadge>
        </div>

        <Link to={`/basketball/matches/${m.event_id}`} className="block space-y-2 group">
          {[m.away_team, m.home_team].map((tm, i) => {
            const prob = i === 0 ? ml.away_prob : ml.home_prob;
            const odds = i === 0 ? ml.away_odds : ml.home_odds;
            return (
              <div key={tm.name} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {tm.logo ? (
                    <img
                      src={tm.logo}
                      alt={tm.short_name}
                      className="w-6 h-6 object-contain shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-surface-cardMuted border border-surface-border flex items-center justify-center text-[10px] font-bold text-slate-300 shrink-0">
                      {tm.short_name}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate group-hover:text-brand-500 transition-colors">
                      {tm.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {tm.record || (i === 0 ? 'Away' : 'Home')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 font-mono">
                  <span className="text-xs text-slate-300">
                    {prob}% <span className="text-amber-300">@{odds.toFixed(2)}</span>
                  </span>
                  {tm.score !== null && (
                    <span className="text-base font-extrabold text-white w-8 text-right">
                      {tm.score}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </Link>

        <div className="pt-2 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="text-slate-400">
            Spread <strong className="text-sky-300">{ps.spread > 0 ? `+${ps.spread}` : ps.spread}</strong> · Total{' '}
            <strong className="text-brand-500">{ps.total_line}</strong> (Proj {ps.total})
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
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                  added
                    ? 'bg-brand-500/20 text-brand-500 border-brand-500/40'
                    : 'bg-surface-cardMuted text-slate-200 border-surface-border hover:border-brand-500/40'
                }`}
              >
                {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                <span>{added ? 'In Slip' : `${topRec.pick} @${topRec.odds.toFixed(2)}`}</span>
              </button>
            )}
            <Link
              to={`/basketball/matches/${m.event_id}`}
              className="inline-flex items-center gap-0.5 text-brand-500 hover:underline font-semibold"
            >
              <span>Props</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </TxCard>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-brand-500" />
            <span>Basketball Intelligence &amp; Matchups</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            NBA · EuroLeague · FIBA · NCAA · WNBA — Winner, Handicap, Totals, Quarters &amp; Player Props
          </p>
        </div>

        <TxTabBar
          activeTab={viewTab}
          onChange={switchTab}
          tabs={[
            { id: 'fixtures', label: 'Fixtures', icon: Activity, count: rawMatches.length },
            { id: 'slips', label: 'Slips & Picks', icon: Sparkles },
            { id: 'standings', label: 'Standings', icon: Trophy },
            { id: 'tournaments', label: 'Leagues' },
            { id: 'ledger', label: 'Ledger' },
          ]}
        />
      </div>

      {/* Shared Calendar & Timezone Slider (matches Cricket & Football) */}
      {(viewTab === 'fixtures' || viewTab === 'slips') && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMonthMode(false)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  !monthMode
                    ? 'bg-brand-500/20 text-brand-500 border-brand-500/40'
                    : 'bg-surface-card text-slate-300 border-surface-border hover:text-white'
                }`}
              >
                Day View
              </button>
              <button
                type="button"
                onClick={() => setMonthMode(true)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  monthMode
                    ? 'bg-brand-500/20 text-brand-500 border-brand-500/40'
                    : 'bg-surface-card text-slate-300 border-surface-border hover:text-white'
                }`}
              >
                Full Month ({activeMonth})
              </button>
            </div>
            {monthMode && (
              <span className="text-[11px] font-mono text-brand-500">
                Showing full {activeMonth} schedule ({rawMatches.length} fixtures)
              </span>
            )}
          </div>
          {!monthMode && (
            <DateSliderTabs
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              selectedStatus={statusFilter === 'all' ? undefined : statusFilter}
              onSelectStatus={(s) => setStatusFilter((s as StatusFilter) || 'all')}
              timeZone={timeZone}
              onTimeZoneChange={setTimeZone}
              liveCount={rawMatches.filter((m) => m.status === 'LIVE').length}
            />
          )}
        </div>
      )}

      {viewTab === 'fixtures' && (
        <div className="space-y-4">
          {/* Search + Status + League Filter Bar */}
          <TxCard className="p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 rounded-xl bg-surface-base p-1 border border-surface-border">
                {(['all', 'LIVE', 'SCHEDULED', 'FINISHED'] as StatusFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                      statusFilter === st
                        ? 'bg-brand-500 text-surface-base'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {st === 'all' ? 'All' : st === 'LIVE' ? 'Live' : st === 'SCHEDULED' ? 'Upcoming' : 'Final'}
                  </button>
                ))}
              </div>

              <TxSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search team or league..."
                className="w-full sm:w-64"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t border-surface-border">
              {[{ key: 'all', short_name: 'All Leagues' }, ...(tourneyData?.tournaments || [])].map(
                (lg) => (
                  <button
                    key={lg.key}
                    type="button"
                    onClick={() => updateLeague(lg.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono whitespace-nowrap border transition-colors ${
                      leagueFilter === lg.key
                        ? 'bg-brand-500/15 text-brand-500 border-brand-500/40 font-semibold'
                        : 'bg-surface-base text-slate-400 border-surface-border hover:text-white'
                    }`}
                  >
                    {lg.short_name}
                  </button>
                ),
              )}
            </div>
          </TxCard>

          {isLoading ? (
            <LoadingSpinner label="Syncing live NBA, EuroLeague, FIBA & NCAA basketball fixtures..." />
          ) : filteredMatches.length === 0 ? (
            <TxEmptyState
              icon={Activity}
              title={`No Basketball fixtures for ${selectedDate || todayStr}`}
              description="Try another date on the calendar or switch back to All Leagues."
            />
          ) : (
            <>
              {liveMatches.length > 0 && (
                <section className="space-y-3">
                  <TxSectionHeader
                    icon={Flame}
                    title={`Live Games Now (${liveMatches.length})`}
                  />
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {liveMatches.map(renderMatchCard)}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <TxSectionHeader
                  icon={Activity}
                  title={`Slate & Predictions (${otherMatches.length})`}
                />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {otherMatches.map(renderMatchCard)}
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {viewTab === 'slips' && (
        <BasketballSlipsSection matches={rawMatches} selectedDate={selectedDate || todayStr} />
      )}

      {viewTab === 'standings' && (
        <TxCard className="space-y-4">
          <TxSectionHeader
            icon={Trophy}
            title="League Standings"
            right={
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
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors ${
                      standingsSlug === s.slug
                        ? 'bg-brand-500/20 text-brand-500 border-brand-500/40 font-semibold'
                        : 'bg-surface-base text-slate-400 border-surface-border hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            }
          />
          {standingsLoading ? (
            <LoadingSpinner label="Loading standings..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-surface-border text-[10px] uppercase text-slate-400 bg-surface-base">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Team</th>
                    <th className="py-2 px-2">Conf</th>
                    <th className="py-2 px-2 text-center">W</th>
                    <th className="py-2 px-2 text-center">L</th>
                    <th className="py-2 px-2 text-right">PCT</th>
                    <th className="py-2 px-3 text-right">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {(standingsData?.standings || []).slice(0, 30).map((row, idx) => (
                    <tr key={`${row.team_name}-${idx}`} className="hover:bg-surface-cardMuted/60">
                      <td className="py-2 px-3 font-mono text-slate-400">{row.rank}</td>
                      <td className="py-2 px-3 font-semibold text-white flex items-center gap-2">
                        {row.logo && (
                          <img src={row.logo} alt={row.short_name} className="w-4 h-4 object-contain" />
                        )}
                        <span>{row.team_name}</span>
                      </td>
                      <td className="py-2 px-2 text-[10px] text-slate-400">{row.group}</td>
                      <td className="py-2 px-2 text-center font-mono text-emerald-400">{row.wins}</td>
                      <td className="py-2 px-2 text-center font-mono text-rose-400">{row.losses}</td>
                      <td className="py-2 px-2 text-right font-mono text-brand-500">{row.win_pct}</td>
                      <td className="py-2 px-3 text-right font-mono text-slate-300">{row.streak}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TxCard>
      )}

      {viewTab === 'ledger' && (
        <MultiSportLedgerCard sport="basketball" title="Basketball Recorded Matches & Settlement Ledger" />
      )}

      {viewTab === 'tournaments' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(tourneyData?.tournaments || []).map((t) => (
            <TxCard key={t.key} variant="interactive" className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{t.name}</span>
                <TxBadge tone="accent">{t.short_name}</TxBadge>
              </div>
              <div className="text-xs text-slate-400">
                Region: {t.region} · Tier: {t.tier.toUpperCase()}
              </div>
              <button
                type="button"
                onClick={() => updateLeague(t.key)}
                className="text-xs text-brand-500 font-semibold hover:underline"
              >
                View {t.short_name} Fixtures →
              </button>
            </TxCard>
          ))}
        </div>
      )}
    </div>
  );
};
