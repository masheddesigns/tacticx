import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
import { getLeagueMeta } from './MatchExplorerPage';
import { getLeaguePriority } from '../lib/leagueLogos';
import { getRelativeDateLabel, getTodayString, getDayOffsetString, formatDayDisplay, detectLocalTimeZone, getSavedTimeZone, setSavedTimeZone } from '../lib/utils';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorCard } from '../components/common/ErrorCard';
import { Badge } from '../components/common/Badge';

export const DashboardPage: React.FC = () => {
  const detectedTz = detectLocalTimeZone();
  const [timeZone, setTimeZone] = useState<string>(() => getSavedTimeZone());

  // Dynamically calculate today, yesterday, tomorrow based on detected/selected timezone
  const todayStr = getTodayString(timeZone);
  const yesterdayStr = getDayOffsetString(-1, timeZone);
  const tomorrowStr = getDayOffsetString(1, timeZone);

  // FotMob Homepage Filter State: default to today in user's detected timezone
  const [selectedDate, setSelectedDate] = useState<string | undefined>(todayStr);
  const [selectedStatus, setSelectedStatus] = useState<string | undefined>(undefined);
  const [selectedLeague, setSelectedLeague] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState<string>('');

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
    const localFallback = detectedTz === 'UTC' ? 'Asia/Kolkata' : detectedTz;
    const nextTz = tz || (timeZone === 'UTC' ? localFallback : 'UTC');
    setSavedTimeZone(nextTz);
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
  const primaryCompetitions: CompetitionData[] = [
    {
      code: 'EPL',
      name: 'Premier League',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['EPL']?.fixture_count || 0,
      upcomingCount: competitionsMap['EPL']?.upcoming || 0,
      latestObservation: competitionsMap['EPL']?.latest_observation,
    },
    {
      code: 'LA_LIGA',
      name: 'La Liga',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['LA_LIGA']?.fixture_count || 0,
      upcomingCount: competitionsMap['LA_LIGA']?.upcoming || 0,
      latestObservation: competitionsMap['LA_LIGA']?.latest_observation,
    },
    {
      code: 'SERIE_A',
      name: 'Serie A',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['SERIE_A']?.fixture_count || 0,
      upcomingCount: competitionsMap['SERIE_A']?.upcoming || 0,
      latestObservation: competitionsMap['SERIE_A']?.latest_observation,
    },
    {
      code: 'BUNDESLIGA',
      name: 'Bundesliga',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['BUNDESLIGA']?.fixture_count || 0,
      upcomingCount: competitionsMap['BUNDESLIGA']?.upcoming || 0,
      latestObservation: competitionsMap['BUNDESLIGA']?.latest_observation,
    },
    {
      code: 'LIGUE_1',
      name: 'Ligue 1',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['LIGUE_1']?.fixture_count || 0,
      upcomingCount: competitionsMap['LIGUE_1']?.upcoming || 0,
      latestObservation: competitionsMap['LIGUE_1']?.latest_observation,
    },
    {
      code: 'UCL',
      name: 'UEFA Champions League',
      season: '2026/27 Group Stage',
      fixtureCount: competitionsMap['UCL']?.fixture_count || 0,
      upcomingCount: competitionsMap['UCL']?.upcoming || 0,
      latestObservation: competitionsMap['UCL']?.latest_observation,
    },
    {
      code: 'UEL',
      name: 'UEFA Europa League',
      season: '2026/27 Group Stage',
      fixtureCount: competitionsMap['UEL']?.fixture_count || 0,
      upcomingCount: competitionsMap['UEL']?.upcoming || 0,
      latestObservation: competitionsMap['UEL']?.latest_observation,
    },
    {
      code: 'UECL',
      name: 'UEFA Conference League',
      season: '2026/27 Group Stage',
      fixtureCount: competitionsMap['UECL']?.fixture_count || 0,
      upcomingCount: competitionsMap['UECL']?.upcoming || 0,
      latestObservation: competitionsMap['UECL']?.latest_observation,
    },
    {
      code: 'MLS',
      name: 'Major League Soccer',
      season: '2026 Season',
      fixtureCount: competitionsMap['MLS']?.fixture_count || 0,
      upcomingCount: competitionsMap['MLS']?.upcoming || 0,
      latestObservation: competitionsMap['MLS']?.latest_observation,
    },
    {
      code: 'LIGA_ARG',
      name: 'Liga Profesional',
      season: '2026 Season',
      fixtureCount: competitionsMap['LIGA_ARG']?.fixture_count || 0,
      upcomingCount: competitionsMap['LIGA_ARG']?.upcoming || 0,
      latestObservation: competitionsMap['LIGA_ARG']?.latest_observation,
    },
    {
      code: 'BRA_SERIE_A',
      name: 'Brasileirão Série A',
      season: '2026 Season',
      fixtureCount: competitionsMap['BRA_SERIE_A']?.fixture_count || 0,
      upcomingCount: competitionsMap['BRA_SERIE_A']?.upcoming || 0,
      latestObservation: competitionsMap['BRA_SERIE_A']?.latest_observation,
    },
    {
      code: 'ISL',
      name: 'Indian Super League',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['ISL']?.fixture_count || 0,
      upcomingCount: competitionsMap['ISL']?.upcoming || 0,
      latestObservation: competitionsMap['ISL']?.latest_observation,
    },
    {
      code: 'SAUDI_PRO',
      name: 'Saudi Pro League',
      season: '2026/27 Season',
      fixtureCount: competitionsMap['SAUDI_PRO']?.fixture_count || 0,
      upcomingCount: competitionsMap['SAUDI_PRO']?.upcoming || 0,
      latestObservation: competitionsMap['SAUDI_PRO']?.latest_observation,
    },
    {
      code: 'ACL_ELITE',
      name: 'AFC Champions League Elite',
      season: '2026/27 Group Stage',
      fixtureCount: competitionsMap['ACL_ELITE']?.fixture_count || 0,
      upcomingCount: competitionsMap['ACL_ELITE']?.upcoming || 0,
      latestObservation: competitionsMap['ACL_ELITE']?.latest_observation,
    },
    {
      code: 'ACL_TWO',
      name: 'AFC Champions League Two',
      season: '2026/27 Group Stage',
      fixtureCount: competitionsMap['ACL_TWO']?.fixture_count || 0,
      upcomingCount: competitionsMap['ACL_TWO']?.upcoming || 0,
      latestObservation: competitionsMap['ACL_TWO']?.latest_observation,
    },
    {
      code: 'J_LEAGUE',
      name: 'Japanese J.League',
      season: '2026 Season',
      fixtureCount: competitionsMap['J_LEAGUE']?.fixture_count || 0,
      upcomingCount: competitionsMap['J_LEAGUE']?.upcoming || 0,
      latestObservation: competitionsMap['J_LEAGUE']?.latest_observation,
    },
    {
      code: 'NATIONS_LEAGUE',
      name: 'UEFA Nations League',
      season: '2026/27 Active Matchday',
      fixtureCount: competitionsMap['NATIONS_LEAGUE']?.fixture_count || 0,
      upcomingCount: competitionsMap['NATIONS_LEAGUE']?.upcoming || 0,
      latestObservation: competitionsMap['NATIONS_LEAGUE']?.latest_observation,
    },
    {
      code: 'FRIENDLIES',
      name: 'International Friendlies',
      season: '2026 Active Window',
      fixtureCount: competitionsMap['FRIENDLIES']?.fixture_count || 0,
      upcomingCount: competitionsMap['FRIENDLIES']?.upcoming || 0,
      latestObservation: competitionsMap['FRIENDLIES']?.latest_observation,
    },
  ];

  const totalFixtures = Object.values(competitionsMap).reduce(
    (sum, c) => sum + (c.fixture_count || 0),
    0
  );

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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      {dashError && <ErrorCard error={dashError as Error} title="Dashboard Telemetry Degraded" />}

      {/* 1. FotMob Top Match Header & KPI Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[#242938]">
        <div>
          <div className="flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-[#21e786]" />
            <h1 className="text-2xl font-extrabold tracking-tight text-white font-sans">
              Matches & Live Scores
            </h1>
            <Badge variant={isEngineReady ? 'success' : 'warning'} size="sm">
              {isEngineReady ? 'FotMob Live Feed' : 'Degraded'}
            </Badge>
          </div>
          <p className="text-xs text-slate-400 mt-1 font-sans">
            Real-time live fixtures, minutes, scores, mathematical market probabilities & MiroFish AI.
          </p>
        </div>

        {/* Quick Stats Badges */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs font-mono tabular-nums">
            <span
              className={`w-2 h-2 rounded-full bg-fotmob-red ${
                liveMatches.length > 0 ? 'animate-ping' : 'opacity-60'
              }`}
            />
            <span className="text-fotmob-red font-bold">{liveMatches.length}</span>
            <span className="text-fotmob-textMuted font-sans">Live In-Play</span>
          </div>

          <div className="px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs font-mono tabular-nums">
            <span className="text-fotmob-green font-bold">{totalFixtures}</span>
            <span className="text-fotmob-textMuted ml-1.5 font-sans">Fixtures</span>
          </div>

          <div
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-card border border-surface-border text-[11px] font-mono tabular-nums text-fotmob-green"
            title="Automatic live updates every 10 seconds"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-fotmob-green" />
            <span>Auto-Sync 10s</span>
          </div>

          <button
            onClick={() => {
              refetchLive();
              refetchMatches();
            }}
            disabled={isMatchesFetching}
            className="p-2 rounded-lg border border-surface-border bg-surface-card text-slate-300 hover:text-white hover:border-fotmob-green/50 transition-colors disabled:opacity-50"
            title="Refresh Live Scores"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isMatchesFetching ? 'animate-spin text-fotmob-green' : ''}`} />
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
      <div className="rounded-2xl border border-[#242938] bg-[#161922] p-3 sm:p-4 space-y-3 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search clubs e.g. Arsenal, Real Madrid, Kerala Blasters, Flamengo…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs bg-[#11141c] border border-[#242938] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#21e786]/60 transition-colors"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedLeague || ''}
              onChange={(e) => setSelectedLeague(e.target.value || undefined)}
              className="w-full px-3 py-2 rounded-xl text-xs bg-[#11141c] border border-[#242938] text-slate-200 focus:outline-none focus:border-[#21e786]/60 cursor-pointer"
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
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-sans text-slate-300 hover:text-white bg-[#1e222e] hover:bg-[#252b3a] border border-[#242938] transition-colors flex-shrink-0"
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
        <div className="rounded-2xl border border-rose-900/60 bg-gradient-to-r from-rose-950/40 via-surface-card to-slate-900/80 p-4 space-y-3 shadow-md">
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

          <div className="divide-y divide-rose-950/60 rounded-xl overflow-hidden border border-rose-900/40 bg-surface-card">
            {liveMatches.slice(0, 4).map((m) => (
              <MatchRow key={m.id} match={m} timeZone={timeZone} />
            ))}
          </div>
        </div>
      )}

      {/* 3. Daily AI Predictions & Rankings Section (Ranked Outcomes, Top Bankers, League-Wise) */}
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

      {/* 4. FotMob Hierarchical League-Grouped Fixture Cards */}
      <div className="space-y-4">
        {matchesLoading ? (
          <div className="rounded-2xl border border-surface-border bg-surface-card p-12 text-center">
            <LoadingSpinner label="Fetching canonical fixtures..." />
          </div>
        ) : matchesError ? (
          <ErrorCard error={matchesError as Error} title="Unable to Load Matches" onRetry={() => refetchMatches()} />
        ) : homepageMatches.length === 0 ? (
          <div className="rounded-2xl border border-surface-border bg-surface-card p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-surface-cardMuted border border-surface-border flex items-center justify-center text-slate-400">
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
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#21e786] text-[#0e1015] hover:bg-[#1cd378] transition-colors shadow-sm"
              >
                View Today's Matches
              </button>
              <button
                onClick={() => handleSelectDay(getDayOffsetString(1, timeZone))}
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#1e222e] text-white hover:bg-[#242938] border border-[#242938] transition-colors"
              >
                View Tomorrow's Slate
              </button>
              <button
                onClick={() => {
                  setSelectedStatus('SCHEDULED');
                  setSelectedDate(undefined);
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-medium bg-[#1e222e] text-slate-200 hover:text-white border border-[#242938] transition-colors"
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
                className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-medium bg-[#1e222e] text-slate-400 hover:text-slate-200 border border-[#242938] transition-colors"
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
                  className="rounded-2xl border border-surface-border bg-surface-card overflow-hidden shadow-sm"
                >
                  {/* FotMob League Header Banner */}
                  <div className="px-4 py-2.5 bg-surface-card border-b border-surface-border flex items-center justify-between">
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

                    <span className="text-[11px] font-mono text-slate-400 bg-surface-base px-2 py-0.5 rounded-md border border-surface-border">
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

      {/* 5. Competitions Overview Grid */}
      <section className="space-y-4 pt-4 border-t border-surface-border/70">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <Database className="w-4 h-4 text-fotmob-green" />
            <span>Supported Competitions Overview</span>
          </h2>
          <span className="text-xs font-mono text-slate-400">{primaryCompetitions.length} Supported Competitions</span>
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
