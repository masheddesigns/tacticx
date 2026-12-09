import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Check,
  ChevronRight,
  Flame,
  Plus,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useTennisMatches } from '../api/queries';
import { TennisMatchItem } from '../api/types';
import { DateSliderTabs } from '../components/matches/DateSliderTabs';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { MultiSportLedgerCard } from '../components/sports/MultiSportLedgerCard';
import { CrossSportSlipsBanner } from '../components/sports/CrossSportSlipsBanner';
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

type TennisViewTab = 'fixtures' | 'slips' | 'ledger' | 'tours';
type StatusFilter = 'all' | 'LIVE' | 'SCHEDULED' | 'FINISHED';

export const TennisPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { timeZone, setTimeZone } = useTimeZone();
  const todayStr = useMemo(() => getTodayString(timeZone), [timeZone]);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(() =>
    getTodayString(timeZone),
  );
  const [allSlateMode, setAllSlateMode] = useState<boolean>(false);

  const [viewTab, setViewTab] = useState<TennisViewTab>(() => {
    const t = searchParams.get('tab');
    return t === 'slips' || t === 'ledger' || t === 'tours' ? t : 'fixtures';
  });
  const [tourFilter, setTourFilter] = useState<string>(() => searchParams.get('tour') || 'all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab');
    const tr = searchParams.get('tour');
    setViewTab(t === 'slips' || t === 'ledger' || t === 'tours' ? t : 'fixtures');
    if (tr) setTourFilter(tr);
    else if (!t) setTourFilter('all');
  }, [searchParams]);

  const switchTab = (nextTab: TennisViewTab) => {
    setViewTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'fixtures') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const updateTour = (nextTour: string) => {
    setTourFilter(nextTour);
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (nextTour === 'all') next.delete('tour');
    else next.set('tour', nextTour);
    setSearchParams(next, { replace: true });
  };

  const { data, isLoading } = useTennisMatches({
    tour: tourFilter,
    date: allSlateMode ? undefined : (selectedDate || todayStr),
    tz: timeZone === 'local' ? 'UTC' : timeZone,
  });
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const rawMatches = data?.matches || [];
  const filteredMatches = useMemo(() => {
    return rawMatches.filter((m) => {
      if (statusFilter === 'LIVE' && m.status !== 'LIVE') return false;
      if (statusFilter === 'SCHEDULED' && m.status !== 'UPCOMING') return false;
      if (statusFilter === 'FINISHED' && m.status !== 'FINISHED') return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !m.name.toLowerCase().includes(q) &&
          !m.tournament.toLowerCase().includes(q) &&
          !m.league.short_name.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [rawMatches, statusFilter, search]);

  const liveMatches = filteredMatches.filter((m) => m.status === 'LIVE');
  const otherMatches = filteredMatches.filter((m) => m.status !== 'LIVE');

  // Curated Tennis Slips from selected date's matches (active on today/future, settled on past dates)
  const slipPool = useMemo(() => {
    const active = rawMatches.filter((m) => m.status !== 'FINISHED');
    return active.length > 0 ? active : rawMatches;
  }, [rawMatches]);
  const curatedSlips = useMemo(() => {
    if (!slipPool.length) return [];
    const sortedFav = [...slipPool].sort(
      (a, b) => Math.max(b.prediction.winner.home_prob, b.prediction.winner.away_prob) - Math.max(a.prediction.winner.home_prob, a.prediction.winner.away_prob),
    );
    const banker = sortedFav.slice(0, 3);
    const gamesPicks = slipPool.slice(0, 3);
    const buildSlip = (title: string, badge: string, items: TennisMatchItem[], pickMode: 'winner' | 'games') => {
      const legs = items.map((m) => {
        const rec = pickMode === 'games' ? m.prediction.top_recommendations[1] : m.prediction.top_recommendations[0];
        const favSide = m.prediction.winner.home_prob >= m.prediction.winner.away_prob ? 'home' : 'away';
        const legOutcome =
          m.status === 'FINISHED'
            ? (favSide === 'home' && m.home_team.winner) || (favSide === 'away' && m.away_team.winner)
              ? 'WON'
              : 'LOST'
            : 'PENDING';
        return {
          event_id: m.event_id,
          fixture: m.name,
          league: `${m.league.short_name} · ${m.tournament}`,
          market: rec?.market || 'Winner',
          pick: rec?.pick || m.home_team.name,
          prob: rec?.prob || 55,
          odds: rec?.odds || 1.75,
          kickoff: m.start_time_utc,
          outcome: legOutcome,
        };
      });
      const totalOdds = legs.reduce((acc, l) => acc * l.odds, 1);
      const winProb = Math.round(legs.reduce((acc, l) => acc * (l.prob / 100), 1) * 100);
      return { title, badge, legs, totalOdds: Number(totalOdds.toFixed(2)), winProb };
    };
    return [
      buildSlip('Tennis Safe Banker Treble', 'Surface Elo', banker, 'winner'),
      buildSlip('Total Games & Tiebreak Acca', 'Hold/Break', gamesPicks, 'games'),
    ];
  }, [slipPool]);

  const renderCard = (m: TennisMatchItem) => {
    const w = m.prediction.winner;
    const topRec = m.prediction.top_recommendations?.[0];
    const legId = `tn-card-${m.event_id}`;
    const added = hasLeg(legId);

    return (
      <TxCard key={m.event_id} variant="interactive" className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <TxBadge tone="neutral">{m.league.short_name} · {m.tournament}</TxBadge>
            <span className="font-mono text-[10px] text-slate-400 shrink-0">
              {formatKickoffClock(m.start_time_utc, timeZone)}
            </span>
          </div>
          <TxBadge tone={m.status === 'LIVE' ? 'live' : m.status === 'FINISHED' ? 'neutral' : 'success'}>
            {m.status === 'LIVE' ? '● LIVE' : m.status_detail || m.status}
          </TxBadge>
        </div>

        <Link to={`/tennis/matches/${m.event_id}`} className="block space-y-2 group">
          {[m.home_team, m.away_team].map((pl, idx) => {
            const prob = idx === 0 ? w.home_prob : w.away_prob;
            const odds = idx === 0 ? w.home_odds : w.away_odds;
            return (
              <div key={pl.name} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {pl.logo && <img src={pl.logo} alt={pl.short_name} className="w-5 h-3.5 object-cover rounded-sm shrink-0" />}
                  <span className="text-sm font-bold text-white truncate group-hover:text-brand-500 transition-colors">
                    {pl.name}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 font-mono text-xs shrink-0">
                  <span className="text-slate-300">
                    {prob}% <span className="text-amber-300">@{odds.toFixed(2)}</span>
                  </span>
                  {pl.sets.length > 0 && <span className="text-white font-bold">{pl.sets.join(' ')}</span>}
                </div>
              </div>
            );
          })}
        </Link>

        <div className="pt-2 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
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
            <Link to={`/tennis/matches/${m.event_id}`} className="inline-flex items-center gap-0.5 text-brand-500 hover:underline">
              <span>Markets</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </TxCard>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
      {/* Header matching Cricket & Basketball */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-brand-500" />
            <span>Tennis Intelligence &amp; Parimatch Markets</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            ATP · WTA · Grand Slams — Surface Elo, Hold/Break %, Set Betting, Total Games &amp; Tiebreak Props
          </p>
        </div>

        <TxTabBar
          activeTab={viewTab}
          onChange={switchTab}
          tabs={[
            { id: 'fixtures', label: 'Matches', icon: Activity, count: rawMatches.length },
            { id: 'slips', label: 'Slips & Picks', icon: Sparkles },
            { id: 'ledger', label: 'Ledger', icon: ShieldCheck },
            { id: 'tours', label: 'Tours' },
          ]}
        />
      </div>

      {/* Shared Calendar & Timezone Slider (always visible, matches Football, Cricket & Basketball) */}
      {(viewTab === 'fixtures' || viewTab === 'slips') && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAllSlateMode(false)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                !allSlateMode
                  ? 'bg-brand-500/20 text-brand-500 border-brand-500/40'
                  : 'bg-surface-card text-slate-300 border-surface-border hover:text-white'
              }`}
            >
              Day View
            </button>
            <button
              type="button"
              onClick={() => setAllSlateMode(true)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                allSlateMode
                  ? 'bg-brand-500/20 text-brand-500 border-brand-500/40'
                  : 'bg-surface-card text-slate-300 border-surface-border hover:text-white'
              }`}
            >
              All Current Slate ({rawMatches.length})
            </button>
          </div>
          <DateSliderTabs
            selectedDate={selectedDate}
            onSelectDate={(d) => {
              setAllSlateMode(false);
              setSelectedDate(d);
            }}
            selectedStatus={statusFilter === 'all' ? undefined : statusFilter}
            onSelectStatus={(s: string | undefined) => setStatusFilter((s as StatusFilter) || 'all')}
            timeZone={timeZone}
            onTimeZoneChange={setTimeZone}
            liveCount={rawMatches.filter((m) => m.status === 'LIVE').length}
          />
        </div>
      )}

      {viewTab === 'fixtures' && (
        <div className="space-y-5">
          {/* Search & Tour Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:w-72">
              <TxSearchInput value={search} onChange={setSearch} placeholder="Search players or tournament..." />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'atp', 'wta'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => updateTour(t)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono uppercase border transition-colors ${
                    tourFilter === t
                      ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                      : 'bg-surface-card text-slate-400 border-surface-border hover:text-white'
                  }`}
                >
                  {t === 'all' ? 'All Tours' : t}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <LoadingSpinner label="Syncing live ATP & WTA Tennis draws..." />
          ) : filteredMatches.length === 0 ? (
            <TxEmptyState
              icon={Trophy}
              title="No Tennis matches match this filter"
              description="Try switching to All Current Slate or clearing the search filter."
            />
          ) : (
            <div className="space-y-6">
              {liveMatches.length > 0 && (
                <section className="space-y-3">
                  <TxSectionHeader title={`Live On Court (${liveMatches.length})`} icon={Flame} />
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {liveMatches.map(renderCard)}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <TxSectionHeader title={`Scheduled & Recent Matches (${otherMatches.length})`} icon={Activity} />
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {otherMatches.map(renderCard)}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {viewTab === 'slips' && (
        <div className="space-y-4">
          <TxSectionHeader title="Curated Tennis Slips & Accas" icon={Sparkles} />
          {curatedSlips.length === 0 ? (
            <TxEmptyState icon={Sparkles} title="No active Tennis slips right now" description="Slips populate automatically when upcoming ATP/WTA matches are live." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {curatedSlips.map((sl) => (
                <TxCard key={sl.title} className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-bold text-white">{sl.title}</div>
                      <div className="text-[11px] font-mono text-slate-400">{sl.badge} · Win Prob {sl.winProb}%</div>
                    </div>
                    <span className="text-lg font-black font-mono text-brand-500">{sl.totalOdds}x</span>
                  </div>
                  <div className="space-y-1.5">
                    {sl.legs.map((lg) => (
                      <Link
                        key={lg.event_id}
                        to={`/tennis/matches/${lg.event_id}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-surface-base border border-surface-border hover:border-brand-500/50 px-3 py-2 text-xs transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{lg.fixture}</div>
                          <div className="text-[10px] font-mono text-slate-400 truncate">{lg.league} · {lg.pick}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {lg.outcome !== 'PENDING' && (
                            <TxBadge tone={lg.outcome === 'WON' ? 'success' : 'warning'}>{lg.outcome}</TxBadge>
                          )}
                          <span className="font-mono font-bold text-brand-500">@{lg.odds.toFixed(2)}</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </TxCard>
              ))}
            </div>
          )}
          <CrossSportSlipsBanner selectedDate={allSlateMode ? todayStr : (selectedDate || todayStr)} />
        </div>
      )}

      {viewTab === 'ledger' && (
        <MultiSportLedgerCard sport="tennis" title="Tennis Recorded Matches & Settlement Ledger" />
      )}

      {viewTab === 'tours' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { key: 'atp', name: 'ATP Tour & Next Gen Finals', desc: 'Men’s singles draws, Surface Elo & Hold/Break probabilities' },
            { key: 'wta', name: 'WTA Tour & Challenger', desc: 'Women’s singles draws, Set Betting & Total Games markets' },
          ].map((tr) => (
            <TxCard key={tr.key} className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">{tr.name}</span>
                <TxBadge tone="success">{tr.key.toUpperCase()}</TxBadge>
              </div>
              <p className="text-xs text-slate-400">{tr.desc}</p>
              <button
                type="button"
                onClick={() => {
                  updateTour(tr.key);
                  switchTab('fixtures');
                }}
                className="text-xs font-semibold text-brand-500 hover:underline"
              >
                View {tr.key.toUpperCase()} Matches →
              </button>
            </TxCard>
          ))}
        </div>
      )}
    </div>
  );
};
