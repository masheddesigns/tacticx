import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Activity,
  Database,
  Calendar,
  ArrowRight,
  Clock,
  Sparkles,
  Trophy,
  Search,
  RotateCcw,
  RefreshCw,
  Flame,
} from 'lucide-react';
import {
  useJobDashboard,
  useSources,
  useAcquisitionStatus,
  useUpcomingMatches,
  useMatches,
  useReadyProbe,
  useLeagues,
  useDailySlips,
  useReadinessReport,
} from '../api/queries';
import { CurrentSeasonBanner } from '../components/dashboard/CurrentSeasonBanner';
import { CompetitionCards, CompetitionData } from '../components/dashboard/CompetitionCards';
import { MatchRow } from '../components/matches/MatchRow';
import { DateSliderTabs } from '../components/matches/DateSliderTabs';
import { DailyAIPredictionsSection } from '../components/dashboard/DailyAIPredictionsSection';
import { TournamentFuturesSection } from '../components/sports/TournamentFuturesSection';
import { CrossSportSlipsBanner } from '../components/sports/CrossSportSlipsBanner';
import { getLeagueMeta } from './MatchExplorerPage';
import { getLeaguePriority } from '../lib/leagueLogos';
import { getRelativeDateLabel, getTodayString, getDayOffsetString, formatDayDisplay } from '../lib/utils';
import { useTimeZone } from '../context/TimeZoneContext';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorCard } from '../components/common/ErrorCard';
import { Badge } from '../components/common/Badge';
import { TxTabBar } from '../components/ui/DesignSystem';

const TRACKED_COMPETITION_CARDS: Array<{ code: string; name: string; season: string; aliasCode?: string }> = [
  { code: 'EPL', name: 'Premier League', season: '2026/27 Season' },
  { code: 'LA_LIGA', name: 'La Liga', season: '2026/27 Season' },
  { code: 'SERIE_A', name: 'Serie A', season: '2026/27 Season' },
  { code: 'BUNDESLIGA', name: 'Bundesliga', season: '2026/27 Season' },
  { code: 'LIGUE_1', name: 'Ligue 1', season: '2026/27 Season' },
  { code: 'UCL', name: 'UEFA Champions League', season: '2026/27 Group Stage' },
  { code: 'UEL', name: 'UEFA Europa League', season: '2026/27 Group Stage' },
  { code: 'UECL', name: 'UEFA Conference League', season: '2026/27 Group Stage' },
  { code: 'COPA_DEL_REY', name: 'Copa del Rey', season: '2026/27 Cup' },
  { code: 'DFB_POKAL', name: 'DFB-Pokal', season: '2026/27 Cup' },
  { code: 'COPPA_ITALIA', name: 'Coppa Italia', season: '2026/27 Cup' },
  { code: 'MLS', name: 'Major League Soccer', season: '2026 Season' },
  { code: 'LIGA_ARG', name: 'Liga Profesional', season: '2026 Season' },
  { code: 'BRA_SERIE_A', name: 'Brasileirão Série A', season: '2026 Season' },
  { code: 'ISL', name: 'Indian Super League', season: '2026/27 Season' },
  { code: 'SAUDI_PRO', name: 'Saudi Pro League', season: '2026/27 Season' },
  { code: 'ACL_ELITE', name: 'AFC Champions League Elite', season: '2026/27 Group Stage' },
  { code: 'ACL_TWO', name: 'AFC Champions League Two', season: '2026/27 Group Stage' },
  { code: 'J_LEAGUE', name: 'Japanese J.League', season: '2026 Season' },
  { code: 'NATIONS_LEAGUE', name: 'UEFA Nations League', season: '2026/27 Active Matchday', aliasCode: 'UNL' },
  { code: 'FRIENDLIES', name: 'International Friendlies', season: '2026 Active Window' },
];

export const DashboardPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { timeZone, setTimeZone } = useTimeZone();
  const [isRecordingSeason, setIsRecordingSeason] = useState(false);
  const [seasonRecordNote, setSeasonRecordNote] = useState<string | null>(null);

  // Dynamically calculate today, yesterday, tomorrow based on detected/selected timezone
  const todayStr = getTodayString(timeZone);
  const yesterdayStr = getDayOffsetString(-1, timeZone);
  const tomorrowStr = getDayOffsetString(1, timeZone);

  // FotMob Homepage Filter State: default to today in user's detected timezone
  const [selectedDate, setSelectedDate] = useState<string | undefined>(todayStr);
  const [selectedStatus, setSelectedStatus] = useState<string | undefined>(undefined);
  const [selectedLeague, setSelectedLeague] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [footballTab, setFootballTab] = useState<'fixtures' | 'slips' | 'futures'>('fixtures');

  // Automatically keep date in sync when midnight rolls over or time advances
  useEffect(() => {
    const timer = setInterval(() => {
      const currentToday = getTodayString(timeZone);
      if (selectedDate === todayStr && currentToday !== todayStr) {
        setSelectedDate(currentToday);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [timeZone, todayStr, selectedDate]);

  const handleToggleTimeZone = (tz?: string) => {
    const nextTz = tz || (timeZone === 'UTC' ? 'Asia/Kolkata' : 'UTC');
    setTimeZone(nextTz);
    setSelectedDate(getTodayString(nextTz));
  };

  const { data: dashboard, isLoading: dashLoading, error: dashError } = useJobDashboard();
  const { data: sourcesData } = useSources();
  const { data: acqStatus } = useAcquisitionStatus();
  const { data: readyProbe } = useReadyProbe();
  const { data: upcomingData } = useUpcomingMatches(168);
  const { data: leaguesData } = useLeagues();
  const { data: readinessData } = useReadinessReport();

  // Query live matches right now
  const { data: liveData, refetch: refetchLive } = useMatches({
    status: 'LIVE',
    page_size: 20,
  });

  // Query homepage matches for the selected date or live filter
  const {
    data: matchesData,
    isLoading: matchesLoading,
    error: matchesError,
    refetch: refetchMatches,
    isFetching: isMatchesFetching,
  } = useMatches({
    date: selectedDate,
    tz: timeZone,
    status: selectedStatus,
    league: selectedLeague,
    team: searchQuery || undefined,
    page_size: 50,
  });

  // Query daily prediction slips & ranked predictions for currently active day in IST
  const {
    data: dailySlipsData,
    isLoading: dailySlipsLoading,
    error: dailySlipsError,
    refetch: refetchDailySlips,
  } = useDailySlips(selectedDate || todayStr, timeZone);

  const availableLeagueCodes = leaguesData?.data?.map((l) => l.code) || [
    'EPL',
    'LA_LIGA',
    'SERIE_A',
    'BUNDESLIGA',
    'LIGUE_1',
    'UCL',
    'UEL',
    'UECL',
    'MLS',
    'SAUDI_PRO',
    'ACL_ELITE',
    'ACL_TWO',
    'J_LEAGUE',
    'LIGA_ARG',
    'BRA_SERIE_A',
    'ISL',
    'NATIONS_LEAGUE',
    'FRIENDLIES',
  ];

  const competitionsMap = dashboard?.competitions || {};
  const primaryCompetitions: CompetitionData[] = TRACKED_COMPETITION_CARDS.map((cfg) => {
    const stats = competitionsMap[cfg.code] || (cfg.aliasCode ? competitionsMap[cfg.aliasCode] : undefined);
    return {
      code: cfg.code,
      name: cfg.name,
      season: cfg.season,
      fixtureCount: stats?.fixture_count || 0,
      finishedCount: stats?.finished_count,
      upcomingCount: stats?.upcoming || 0,
      oddsCount: stats?.odds_count,
      latestObservation: stats?.latest_observation,
    };
  });

  const totalFixtures = Object.entries(competitionsMap)
    .filter(([code]) => !(code === 'UNL' && 'NATIONS_LEAGUE' in competitionsMap))
    .reduce((sum, [, c]) => sum + (c.fixture_count || 0), 0);

  const handleRecordSeasonData = async (seasonsBack: number = 0) => {
    try {
      setIsRecordingSeason(true);
      setSeasonRecordNote(
        seasonsBack > 0
          ? `Recording last ${seasonsBack + 1} seasons (2024–2027) across all 21 competitions...`
          : 'Recording 2026/27 season fixtures & odds across all 21 competitions...'
      );
      const res = await fetch(
        `/api/v1/sync/season-backfill?full_season=true&seasons_back=${seasonsBack}&days_ahead=14`,
        { method: 'POST' }
      );
      const json = await res.json();
      if (res.ok && json?.status === 'success') {
        const r = json.result || {};
        setSeasonRecordNote(
          `Recorded ${r.fetched_events ?? 0} events (${r.created_matches ?? 0} new, ${r.updated_matches ?? 0} updated, ${r.odds_added ?? 0} odds)`
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['jobs-dashboard'] }),
          queryClient.invalidateQueries({ queryKey: ['matches'] }),
          queryClient.invalidateQueries({ queryKey: ['leagues'] }),
          queryClient.invalidateQueries({ queryKey: ['daily-slips'] }),
        ]);
      } else {
        setSeasonRecordNote(json?.message || 'Season recorder encountered an error.');
      }
    } catch {
      setSeasonRecordNote('Network error running season recorder.');
    } finally {
      setIsRecordingSeason(false);
    }
  };

  const isEngineReady = readyProbe?.status === 'ok' || readyProbe?.checks?.database === 'ok';
  const liveMatches = liveData?.data || [];
  const homepageMatches = matchesData?.data || [];

  // Group homepage matches by League (FotMob standard)
  const leagueGroups = homepageMatches.reduce<Record<string, typeof homepageMatches>>((acc, m) => {
    const lKey = m.league_name || m.league_code || 'Other Competitions';
    if (!acc[lKey]) acc[lKey] = [];
    acc[lKey].push(m);
    return acc;
  }, {});

  // Sort leagues according to official FotMob hierarchy (EPL -> La Liga -> Serie A -> Bundesliga -> Ligue 1 -> UCL)
  const sortedLeagueEntries = Object.entries(leagueGroups).sort(([leagueA], [leagueB]) => {
    const rankA = getLeaguePriority(leagueA);
    const rankB = getLeaguePriority(leagueB);
    if (rankA !== rankB) return rankA - rankB;
    return leagueA.localeCompare(leagueB);
  });

  const handleSelectLive = () => {
    setSelectedStatus('LIVE');
    setSelectedDate(undefined);
    setSelectedLeague(undefined);
  };

  const handleSelectDay = (day?: string) => {
    setSelectedDate(day);
    setSelectedStatus(undefined);
  };

  const handleResetFilters = () => {
    setSelectedDate(todayStr);
    setSelectedStatus(undefined);
    setSelectedLeague(undefined);
    setSearchQuery('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
      {dashError && <ErrorCard error={dashError as Error} title="Dashboard Telemetry Degraded" />}

      {/* Header (Aligned with Cricket & Basketball) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Trophy className="w-5 h-5 sm:w-6 sm:h-6 text-brand-500" />
            <span>Football Intelligence &amp; Matchups</span>
            <Badge variant={isEngineReady ? 'success' : 'warning'} size="sm">
              {isEngineReady ? 'Live Feed' : 'Degraded'}
            </Badge>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time fixtures, scores, mathematical market probabilities &amp; MiroFish AI predictions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
          <TxTabBar
            className="max-w-full flex-wrap sm:flex-nowrap"
            activeTab={footballTab}
            onChange={(next) => {
              setFootballTab(next);
              if (next === 'slips') {
                document.getElementById('football-slips')?.scrollIntoView({ behavior: 'smooth' });
              } else if (next === 'futures') {
                document.getElementById('football-futures')?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            tabs={[
              { id: 'fixtures', label: 'Fixtures', icon: Calendar, count: totalFixtures },
              { id: 'slips', label: 'Slips & Picks', icon: Sparkles },
              { id: 'futures', label: 'Title & Top 4', icon: Trophy },
            ]}
          />

          <button
            onClick={() => {
              refetchLive();
              refetchMatches();
            }}
            disabled={isMatchesFetching}
            aria-label="Refresh Live Scores"
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 p-2 rounded-xl border border-surface-border bg-surface-card text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-brand-500/50 transition-colors disabled:opacity-50"
            title="Refresh Live Scores"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isMatchesFetching ? 'animate-spin text-brand-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. FotMob Sliding Date Tab Bar */}
      <DateSliderTabs
        selectedDate={selectedDate}
        onSelectDate={handleSelectDay}
        selectedStatus={selectedStatus}
        onSelectStatus={setSelectedStatus}
        timeZone={timeZone}
        onTimeZoneChange={handleToggleTimeZone}
        liveCount={liveMatches.length}
        minDate="2026-10-01"
        maxDate="2026-11-30"
      />

      {/* 3. Search & Competition Filter */}
      <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-3 sm:p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search clubs e.g. Arsenal, Real Madrid, Kerala Blasters, Flamengo…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs bg-[#0F0F12] border border-[#2A2A32] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#C2FF38]/60 transition-colors"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedLeague || ''}
              onChange={(e) => setSelectedLeague(e.target.value || undefined)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-[#0F0F12] border border-[#2A2A32] text-slate-200 focus:outline-none focus:border-[#C2FF38]/60 cursor-pointer"
            >
              <option value="">All Leagues & Cups ({availableLeagueCodes.length})</option>
              {availableLeagueCodes.map((code) => {
                const meta = getLeagueMeta(code);
                return (
                  <option key={code} value={code}>
                    {meta.flag} {meta.name}
                  </option>
                );
              })}
            </select>

            {(selectedStatus || selectedDate !== todayStr || selectedLeague || searchQuery) && (
              <button
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-sans text-slate-300 hover:text-white bg-[#1D1D22] hover:bg-[#252b3a] border border-[#2A2A32] transition-colors flex-shrink-0"
                title="Reset all filters to Today"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>


      {/* 3. Real-Time Live In-Play Matches Banner (Whenever live games exist) */}
      {liveMatches.length > 0 && selectedStatus !== 'LIVE' && (
        <div className="rounded-2xl border border-rose-500/35 bg-surface-card p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping inline-block" />
              <h2 className="text-sm font-bold text-rose-300 font-mono uppercase tracking-wider flex items-center gap-1.5">
                <span>Live Matches In-Play Now</span>
                <span className="px-2 py-0.5 rounded-full bg-rose-900/80 text-white text-[11px]">
                  {liveMatches.length}
                </span>
              </h2>
            </div>
            <button
              onClick={handleSelectLive}
              className="text-xs font-mono text-rose-300 hover:text-white font-semibold flex items-center gap-1"
            >
              <span>View All Live</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-rose-950/60 rounded-xl overflow-hidden border border-rose-900/40 bg-[#141417]">
            {liveMatches.slice(0, 4).map((m) => (
              <MatchRow key={m.id} match={m} timeZone={timeZone} />
            ))}
          </div>
        </div>
      )}

      {/* 3. Daily AI Predictions & Rankings Section (Ranked Outcomes, Top Bankers, League-Wise) */}
      <div id="football-slips" className="space-y-5">
        <CrossSportSlipsBanner selectedDate={selectedDate || todayStr} />
        <DailyAIPredictionsSection
        rankedPredictions={dailySlipsData?.ranked_predictions || []}
        slips={dailySlipsData?.slips || []}
        dateStr={selectedDate || todayStr}
        timeZone={timeZone}
        isLoading={dailySlipsLoading}
        error={dailySlipsError as Error | undefined}
        onRetry={() => refetchDailySlips()}
        onDateChange={handleSelectDay}
      />
      </div>

      {/* 4. FotMob Hierarchical League-Grouped Fixture Cards */}
      <div className="space-y-4">
        {matchesLoading ? (
          <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-12 text-center">
            <LoadingSpinner label="Fetching canonical fixtures..." />
          </div>
        ) : matchesError ? (
          <ErrorCard error={matchesError as Error} title="Unable to Load Matches" onRetry={() => refetchMatches()} />
        ) : homepageMatches.length === 0 ? (
          <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-[#1D1D22] border border-[#2A2A32] flex items-center justify-center text-slate-400">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white font-sans">
                No Fixtures Scheduled for {selectedDate ? formatDayDisplay(selectedDate, timeZone) : 'Selected Date'}
              </h3>
              <p className="text-xs text-slate-400 font-sans max-w-md mx-auto mt-1">
                There are no matches recorded for this specific date in the database.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                onClick={() => handleSelectDay(getTodayString(timeZone))}
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#C2FF38] text-[#0B101C] hover:bg-[#a8e62e] transition-colors shadow-sm"
              >
                View Today's Matches
              </button>
              <button
                onClick={() => handleSelectDay(getDayOffsetString(1, timeZone))}
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#1D1D22] text-white hover:bg-[#2A2A32] border border-[#2A2A32] transition-colors"
              >
                View Tomorrow's Slate
              </button>
              <button
                onClick={() => {
                  setSelectedStatus('SCHEDULED');
                  setSelectedDate(undefined);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-medium bg-[#1D1D22] text-slate-200 hover:text-white border border-[#2A2A32] transition-colors"
              >
                View All Upcoming
              </button>
              <button
                onClick={() => {
                  setSelectedDate(undefined);
                  setSelectedStatus(undefined);
                  setSelectedLeague(undefined);
                  setSearchQuery('');
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-medium bg-[#1D1D22] text-slate-400 hover:text-slate-200 border border-[#2A2A32] transition-colors"
              >
                Clear Date Filter
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {sortedLeagueEntries.map(([leagueKey, matchesInLeague]) => {
              const lMeta = getLeagueMeta(leagueKey);

              return (
                <div
                  key={leagueKey}
                  className="rounded-2xl border border-[#2A2A32] bg-[#141417] overflow-hidden shadow-sm"
                >
                  {/* FotMob League Header Banner */}
                  <div className="px-4 py-2.5 bg-[#141417] border-b border-[#2A2A32] flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="text-lg select-none">{lMeta.flag}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-bold text-white tracking-wide font-sans">
                          {lMeta.name}
                        </span>
                        <span className="text-[11px] text-slate-400 font-mono">
                          • {lMeta.country}
                        </span>
                      </div>
                    </div>

                    <span className="text-[11px] font-mono text-slate-400 bg-[#0B101C] px-2 py-0.5 rounded-md border border-[#2A2A32]">
                      {matchesInLeague.length} {matchesInLeague.length === 1 ? 'match' : 'matches'}
                    </span>
                  </div>

                  {/* League Match Rows */}
                  <div className="divide-y divide-surface-border">
                    {matchesInLeague.map((m) => (
                      <MatchRow key={m.id} match={m} timeZone={timeZone} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tournament Winners & Top-4 Finish Forecast */}
      <TournamentFuturesSection sport="football" />

      {/* 5. Competitions Overview Grid */}
      <section className="space-y-4 pt-4 border-t border-[#2A2A32]/70">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-[#C2FF38]" />
              <span>Supported Competitions Overview</span>
            </h2>
            {seasonRecordNote && (
              <p className="text-xs font-mono text-[#C2FF38] mt-1">{seasonRecordNote}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-mono text-slate-400">
              {totalFixtures} Recorded across {primaryCompetitions.length} Competitions (2024–2027)
            </span>
            <button
              onClick={() => handleRecordSeasonData(0)}
              disabled={isRecordingSeason}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-[#141a24] hover:bg-[#1a2230] text-[#C2FF38] border border-[#C2FF38]/35 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRecordingSeason ? 'animate-spin' : ''}`} />
              <span>{isRecordingSeason ? 'Recording…' : 'Sync 2026/27'}</span>
            </button>
            <button
              onClick={() => handleRecordSeasonData(2)}
              disabled={isRecordingSeason}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-[#141a24] hover:bg-[#1a2230] text-cyan-300 border border-cyan-500/35 disabled:opacity-50 transition-colors"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Backfill Last 2 Seasons</span>
            </button>
          </div>
        </div>

        <CompetitionCards competitions={primaryCompetitions} />
      </section>

      {/* 6. Current Season Controlled Acquisition Active */}
      <CurrentSeasonBanner
        currentSeason={readinessData?.season || acqStatus?.coverage?.current_season || '2026/27'}
        leaguesCoverage={competitionsMap}
        readinessItems={readinessData?.items || []}
      />
    </div>
  );
};
