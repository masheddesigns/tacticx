import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Calendar,
  Check,
  Crown,
  Globe,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { CricketMatch, CricketTournament } from '../api/types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DateSliderTabs } from '../components/matches/DateSliderTabs';
import { CricketSlipsSection } from '../components/sports/CricketSlipsSection';
import { TournamentFuturesSection } from '../components/sports/TournamentFuturesSection';
import { useSlipBuilder } from '../context/SlipBuilderContext';
import { formatDayDisplay, getSavedTimeZone, getTodayString } from '../lib/utils';

type WorkspaceTab = 'fixtures' | 'slips' | 'futures';
type ScopeFilter = 'all' | 'international' | 'major_domestic' | 'domestic';
type FormatFilter = 'all' | 'TEST' | 'ODI' | 'T20';
type StatusFilter = 'all' | 'LIVE' | 'SCHEDULED' | 'FINISHED';

function formatKickoffClock(iso: string, timeZone: string): string {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone && timeZone !== 'local' ? timeZone : undefined,
    });
  } catch {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
}

function formatBadgeColor(fmt: string): string {
  if (fmt === 'TEST') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  if (fmt === 'ODI') return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
}

const CricketTeamAvatar: React.FC<{ logo: string; name: string; shortName: string }> = ({
  logo,
  name,
  shortName,
}) => {
  const [failed, setFailed] = useState(false);
  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={name}
        onError={() => setFailed(true)}
        className="w-5 h-5 rounded-full object-contain bg-slate-900 shrink-0"
      />
    );
  }
  return (
    <div className="w-5 h-5 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-[9px] font-bold text-slate-300 shrink-0">
      {shortName.slice(0, 2)}
    </div>
  );
};

export const CricketPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [timeZone, setTimeZone] = useState<string>(() => getSavedTimeZone());
  const todayStr = useMemo(() => getTodayString(timeZone), [timeZone]);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(() => getTodayString(getSavedTimeZone()));

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
    const t = searchParams.get('tab');
    return t === 'slips' || t === 'futures' ? t : 'fixtures';
  });
  const [scope, setScope] = useState<ScopeFilter>(() => {
    const s = searchParams.get('scope');
    return s === 'international' || s === 'major_domestic' || s === 'domestic' ? s : 'all';
  });
  const [format, setFormat] = useState<FormatFilter>(() => {
    const f = searchParams.get('format')?.toUpperCase();
    return f === 'TEST' || f === 'ODI' || f === 'T20' ? f : 'all';
  });
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const { toggleLeg, hasLeg } = useSlipBuilder();

  useEffect(() => {
    const t = searchParams.get('tab');
    const s = searchParams.get('scope');
    const f = searchParams.get('format')?.toUpperCase();
    setActiveTab(t === 'slips' || t === 'futures' ? t : 'fixtures');
    setScope(s === 'international' || s === 'major_domestic' || s === 'domestic' ? s : 'all');
    setFormat(f === 'TEST' || f === 'ODI' || f === 'T20' ? f : 'all');
  }, [searchParams]);

  const switchTab = (nextTab: WorkspaceTab) => {
    setActiveTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'fixtures') next.delete('tab');
    else next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const updateScope = (nextScope: ScopeFilter) => {
    setScope(nextScope);
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (nextScope === 'all') next.delete('scope');
    else next.set('scope', nextScope);
    setSearchParams(next, { replace: true });
  };

  const updateFormat = (nextFormat: FormatFilter) => {
    setFormat(nextFormat);
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (nextFormat === 'all') next.delete('format');
    else next.set('format', nextFormat);
    setSearchParams(next, { replace: true });
  };

  const cricketQuery = useQuery({
    queryKey: ['cricket-matches', selectedDate || todayStr, scope, format, status, search],
    queryFn: ({ signal }) =>
      apiClient.getCricketMatches({
        date: selectedDate,
        scope,
        format,
        status,
        search,
        signal,
      }),
    refetchInterval: 45_000,
  });

  const data = cricketQuery.data;
  const counts = data?.counts;
  const liveMatches = useMemo(
    () => (data?.matches || []).filter((m) => m.status === 'LIVE'),
    [data?.matches],
  );

  const groupedByLeague = useMemo(() => {
    const map = new Map<string, { leagueName: string; scope: string; matches: CricketMatch[] }>();
    for (const m of data?.matches || []) {
      const key = `${m.league.id || m.league.name}-${m.scope}`;
      if (!map.has(key)) {
        map.set(key, {
          leagueName: m.league.name,
          scope: m.scope,
          matches: [],
        });
      }
      map.get(key)!.matches.push(m);
    }
    return Array.from(map.values());
  }, [data?.matches]);

  const intlTournaments = useMemo(
    () => (data?.tournaments || []).filter((t: CricketTournament) => t.scope === 'international'),
    [data?.tournaments],
  );
  const domesticTournaments = useMemo(
    () => (data?.tournaments || []).filter((t: CricketTournament) => t.scope === 'domestic'),
    [data?.tournaments],
  );

  const dayDisplay = useMemo(
    () => (selectedDate ? formatDayDisplay(selectedDate, timeZone) : `Today (${todayStr})`),
    [selectedDate, timeZone, todayStr],
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* 1. Date Navigation Bar (Matching Football DashboardPage) */}
      <DateSliderTabs
        selectedDate={selectedDate}
        onSelectDate={(d) => {
          setSelectedDate(d || todayStr);
          if (status === 'LIVE') setStatus('all');
        }}
        selectedStatus={status === 'LIVE' ? 'LIVE' : undefined}
        onSelectStatus={(s) => setStatus(s === 'LIVE' ? 'LIVE' : 'all')}
        timeZone={timeZone}
        onTimeZoneChange={setTimeZone}
        liveCount={counts?.live || 0}
      />

      {/* 2. Live In-Play Cricket Banner on Top (Whenever live matches exist) */}
      {liveMatches.length > 0 && (
        <section className="rounded-2xl border border-emerald-500/25 bg-[#0e1518] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <h2 className="text-sm font-bold text-white">
                Live In-Play Cricket ({liveMatches.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => cricketQuery.refetch()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#141c20] text-slate-300 border border-[#242938] hover:text-white"
            >
              <RefreshCw className={`w-3 h-3 ${cricketQuery.isFetching ? 'animate-spin text-[#21e786]' : ''}`} />
              <span>Sync Live</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {liveMatches.slice(0, 6).map((m) => (
              <Link
                key={m.event_id}
                to={`/cricket/matches/${m.event_id}`}
                className="rounded-xl border border-emerald-500/20 bg-[#11191d] hover:border-[#21e786]/50 p-3.5 space-y-2.5 transition-all"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-mono uppercase text-emerald-400 font-semibold">
                    ● LIVE · {m.format_label}
                  </span>
                  <span className="text-slate-400 truncate max-w-[160px]">{m.league.name}</span>
                </div>
                <div className="space-y-1.5">
                  {[m.home_team, m.away_team].map((t, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CricketTeamAvatar logo={t.logo} name={t.name} shortName={t.short_name} />
                        <span className="font-semibold text-white truncate">{t.name}</span>
                      </div>
                      <span className="font-mono text-slate-200 shrink-0">{t.score || '—'}</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-white/5">
                  <span className="text-[#21e786] font-semibold">
                    {m.home_team.short_name} {m.intelligence.home_win_prob}% · {m.away_team.short_name} {m.intelligence.away_win_prob}%
                  </span>
                  <span className="text-slate-400 truncate ml-2">{m.intelligence.projected_total}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Workspace Switcher & Day Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#242938] bg-[#111520] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => switchTab('fixtures')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'fixtures'
                ? 'bg-[#21e786] text-[#090d16]'
                : 'text-slate-300 hover:text-white bg-[#0d111a]'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>{dayDisplay} Fixtures &amp; Predictions ({data?.matches?.length ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('slips')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'slips'
                ? 'bg-[#21e786] text-[#090d16]'
                : 'text-slate-300 hover:text-white bg-[#0d111a]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Slips &amp; High Return</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab('futures')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'futures'
                ? 'bg-[#21e786] text-[#090d16]'
                : 'text-slate-300 hover:text-white bg-[#0d111a]'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Title &amp; Top 4 Forecast</span>
          </button>
        </div>

        {counts && (
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
            <span>Intl <strong className="text-amber-300">{counts.international}</strong></span>
            <span>Test <strong className="text-amber-300">{counts.test}</strong></span>
            <span>ODI <strong className="text-sky-300">{counts.odi}</strong></span>
            <span>T20 <strong className="text-emerald-300">{counts.t20}</strong></span>
          </div>
        )}
      </div>

      {/* 4. Day's Predictions & Slips + Day's Fixtures (Fixtures Tab) */}
      {activeTab === 'fixtures' && (
        <div className="space-y-6">
          {/* That Day's AI Predictions & Curated Slips */}
          <CricketSlipsSection selectedDate={selectedDate} />

          {/* Clean Filter Toolbar */}
          <div className="rounded-xl border border-[#242938] bg-[#111520] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg bg-[#0d111a] p-1 border border-[#242938]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'international', label: 'International' },
                    { id: 'major_domestic', label: 'Main Domestic' },
                    { id: 'domestic', label: 'All Domestic' },
                  ] as { id: ScopeFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateScope(item.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      scope === item.id ? 'bg-[#21e786]/20 text-[#21e786]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center rounded-lg bg-[#0d111a] p-1 border border-[#242938]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'TEST', label: 'Test / FC' },
                    { id: 'ODI', label: 'ODI / List A' },
                    { id: 'T20', label: 'T20 / T20I' },
                  ] as { id: FormatFilter; label: string }[]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => updateFormat(item.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      format === item.id ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team, series, Test, ODI..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0d111a] border border-[#242938] text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#21e786]/50"
              />
            </div>
          </div>

          {/* Day's Fixtures Grouped by Series/League (FotMob-style rows) */}
          {cricketQuery.isLoading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner label={`Loading Cricket fixtures for ${dayDisplay}...`} />
            </div>
          ) : groupedByLeague.length === 0 ? (
            <div className="rounded-xl border border-[#242938] bg-[#111520] p-8 text-center text-sm text-slate-400">
              No cricket fixtures found for {dayDisplay} with the current filters.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedByLeague.map((group) => (
                <section
                  key={`${group.leagueName}-${group.scope}`}
                  className="rounded-xl border border-[#242938] bg-[#111520] overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-2.5 bg-[#161b28] border-b border-[#242938]">
                    <div className="flex items-center gap-2">
                      <Globe className="w-3.5 h-3.5 text-[#21e786]" />
                      <h2 className="text-xs font-semibold text-white">{group.leagueName}</h2>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium uppercase border ${
                          group.scope === 'international'
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {group.scope}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      {group.matches.length} {group.matches.length === 1 ? 'match' : 'matches'}
                    </span>
                  </div>

                  <div className="divide-y divide-[#1d2332]">
                    {group.matches.map((m) => {
                      const hp = m.intelligence.home_win_prob;
                      const ap = m.intelligence.away_win_prob;
                      const favName = hp >= ap ? m.home_team.name : m.away_team.name;
                      const favProb = Math.max(5, Math.min(96, hp >= ap ? hp : ap));
                      const favOdds = Number(Math.max(1.04, (100 / favProb) * 0.96).toFixed(2));
                      const legId = `cricket-${m.event_id}`;

                      return (
                        <div
                          key={m.event_id}
                          className="px-4 py-3 hover:bg-[#151a27]/70 transition-colors flex flex-wrap items-center justify-between gap-3"
                        >
                          <Link
                            to={`/cricket/matches/${m.event_id}`}
                            className="flex items-center gap-4 min-w-0 flex-1"
                          >
                            {/* Time / Status Column */}
                            <div className="w-20 shrink-0 text-center">
                              {m.status === 'LIVE' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                  LIVE
                                </span>
                              ) : m.status === 'FINISHED' ? (
                                <span className="text-[11px] font-mono text-slate-400">FINAL</span>
                              ) : (
                                <span className="text-xs font-mono text-slate-200">
                                  {formatKickoffClock(m.start_time_utc, timeZone)}
                                </span>
                              )}
                              <div className="mt-1">
                                <span className={`px-1.5 py-0.2 rounded text-[9px] font-semibold border ${formatBadgeColor(m.format)}`}>
                                  {m.format_label}
                                </span>
                              </div>
                            </div>

                            {/* Teams & Scores */}
                            <div className="min-w-0 flex-1 space-y-1">
                              {[m.home_team, m.away_team].map((t, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <CricketTeamAvatar logo={t.logo} name={t.name} shortName={t.short_name} />
                                    <span
                                      className={`text-sm truncate ${
                                        t.winner ? 'font-bold text-[#21e786]' : 'font-medium text-slate-100'
                                      }`}
                                    >
                                      {t.name}
                                    </span>
                                  </div>
                                  <span className="text-xs font-mono text-slate-200 shrink-0">
                                    {t.score || '—'}
                                  </span>
                                </div>
                              ))}
                              <div className="text-[11px] text-slate-400 truncate">
                                {m.status_summary}
                              </div>
                            </div>
                          </Link>

                          {/* Model Probs + Add to Slip + Details */}
                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="hidden sm:flex items-center gap-1 text-[11px] font-mono bg-[#0d111a] border border-[#242938] rounded-lg px-2.5 py-1">
                              <span className="text-emerald-400 font-semibold">{m.home_team.short_name} {hp}%</span>
                              {m.intelligence.draw_prob > 0 && (
                                <span className="text-amber-300">· D {m.intelligence.draw_prob}%</span>
                              )}
                              <span className="text-sky-400 font-semibold">· {m.away_team.short_name} {ap}%</span>
                            </div>

                            {m.status !== 'FINISHED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleLeg({
                                    id: legId,
                                    sport: 'cricket',
                                    match_id: Number(m.event_id) || 0,
                                    fixture: m.name,
                                    league: `${m.format_label} · ${m.league.name}`,
                                    market: 'Match Winner',
                                    pick: `${favName} Win`,
                                    odds: favOdds,
                                    probability: favProb / 100,
                                    ev_edge: m.intelligence.tactical_edge,
                                    kickoff_utc: m.start_time_utc,
                                  })
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                                  hasLeg(legId)
                                    ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
                                    : 'bg-[#161b28] text-slate-300 border-[#242938] hover:text-white'
                                }`}
                              >
                                {hasLeg(legId) ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                <span>{hasLeg(legId) ? 'In Slip' : 'Slip'}</span>
                              </button>
                            )}

                            <Link
                              to={`/cricket/matches/${m.event_id}`}
                              className="p-1.5 rounded-md bg-[#161b28] text-slate-300 hover:text-[#21e786] border border-[#242938]"
                              title="Open Match Intelligence"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Tracked Tournaments Directory */}
          <section id="cricket-tournaments" className="rounded-xl border border-[#242938] bg-[#111520] p-5 space-y-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#21e786]" />
              <span>Tracked International &amp; Main Domestic Tournaments</span>
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-amber-300">
                  International Formats
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {intlTournaments.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#242938] bg-[#161b28] px-3 py-2 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-100">{t.name}</div>
                        <div className="text-[10px] text-slate-400">{t.region}</div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${formatBadgeColor(t.format)}`}>
                        {t.format}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] uppercase tracking-wider font-semibold text-[#21e786]">
                  Main Domestic Tournaments
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {domesticTournaments.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#242938] bg-[#161b28] px-3 py-2 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-100">{t.name}</div>
                        <div className="text-[10px] text-slate-400">{t.region}</div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${formatBadgeColor(t.format)}`}>
                        {t.format}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'slips' && <CricketSlipsSection selectedDate={selectedDate} />}

      {activeTab === 'futures' && <TournamentFuturesSection sport="cricket" />}
    </div>
  );
};
