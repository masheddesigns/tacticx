import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  Clock,
  Globe,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useSlipBuilder } from '../context/SlipBuilderContext';
import { apiClient } from '../api/client';
import { CricketMatch, CricketTournament } from '../api/types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { CricketSlipsSection } from '../components/sports/CricketSlipsSection';
import { TournamentFuturesSection } from '../components/sports/TournamentFuturesSection';

type ScopeFilter = 'all' | 'international' | 'major_domestic' | 'domestic';
type FormatFilter = 'all' | 'TEST' | 'ODI' | 'T20';
type StatusFilter = 'all' | 'LIVE' | 'SCHEDULED' | 'FINISHED';

function formatLocalTime(iso: string): string {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const [selectedMatch, setSelectedMatch] = useState<CricketMatch | null>(null);
  const { toggleLeg, hasLeg } = useSlipBuilder();

  useEffect(() => {
    const s = searchParams.get('scope');
    const f = searchParams.get('format')?.toUpperCase();
    setScope(s === 'international' || s === 'major_domestic' || s === 'domestic' ? s : 'all');
    setFormat(f === 'TEST' || f === 'ODI' || f === 'T20' ? f : 'all');
  }, [searchParams]);

  const updateScope = (nextScope: ScopeFilter) => {
    setScope(nextScope);
    const next = new URLSearchParams(searchParams);
    if (nextScope === 'all') next.delete('scope');
    else next.set('scope', nextScope);
    setSearchParams(next, { replace: true });
  };

  const updateFormat = (nextFormat: FormatFilter) => {
    setFormat(nextFormat);
    const next = new URLSearchParams(searchParams);
    if (nextFormat === 'all') next.delete('format');
    else next.set('format', nextFormat);
    setSearchParams(next, { replace: true });
  };

  const detectedTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
    } catch {
      return 'Local';
    }
  }, []);

  const cricketQuery = useQuery({
    queryKey: ['cricket-matches', scope, format, status, search],
    queryFn: ({ signal }) =>
      apiClient.getCricketMatches({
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header & Summary */}
      <div className="rounded-xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight">
                Cricket Match Intelligence
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-[#21e786]/15 text-[#21e786] border border-[#21e786]/30">
                International + Main Domestic
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Live &amp; upcoming Tests, ODIs, T20Is and premier domestic tournaments with format-aware win probability &amp; chase modeling.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Clock className="w-3.5 h-3.5 text-[#21e786]" />
              <span className="text-[#21e786] font-mono">{detectedTz}</span>
            </div>
            <button
              type="button"
              onClick={() => cricketQuery.refetch()}
              disabled={cricketQuery.isFetching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#181d2b] text-slate-200 border border-[#242938] hover:border-[#21e786]/40 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cricketQuery.isFetching ? 'animate-spin text-[#21e786]' : ''}`} />
              {cricketQuery.isFetching ? 'Syncing...' : 'Refresh Live'}
            </button>
          </div>
        </div>

        {/* KPI Pills */}
        {counts && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {[
              { label: 'Total', val: counts.total, accent: 'text-white' },
              { label: 'Live Now', val: counts.live, accent: 'text-emerald-400' },
              { label: 'Upcoming', val: counts.scheduled, accent: 'text-sky-400' },
              { label: 'International', val: counts.international, accent: 'text-amber-300' },
              { label: 'Domestic', val: counts.domestic, accent: 'text-slate-200' },
              { label: 'Test / FC', val: counts.test, accent: 'text-amber-300' },
              { label: 'ODI / List A', val: counts.odi, accent: 'text-sky-300' },
              { label: 'T20 / T20I', val: counts.t20, accent: 'text-emerald-300' },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-lg bg-[#161b28] border border-[#242938] px-3 py-2"
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400">{k.label}</div>
                <div className={`text-base font-bold tabular-nums mt-0.5 ${k.accent}`}>{k.val}</div>
              </div>
            ))}
          </div>
        )}

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#242938]">
          <div className="flex flex-wrap items-center gap-2">
            {/* Scope */}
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
                    scope === item.id
                      ? 'bg-[#21e786]/20 text-[#21e786]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Format */}
            <div className="flex items-center rounded-lg bg-[#0d111a] p-1 border border-[#242938]">
              {(
                [
                  { id: 'all', label: 'All Formats' },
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
                    format === item.id
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Status */}
            <div className="flex items-center rounded-lg bg-[#0d111a] p-1 border border-[#242938]">
              {(
                [
                  { id: 'all', label: 'Any Status' },
                  { id: 'LIVE', label: 'Live' },
                  { id: 'SCHEDULED', label: 'Upcoming' },
                  { id: 'FINISHED', label: 'Finished' },
                ] as { id: StatusFilter; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatus(item.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    status === item.id
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team, series, IPL, Test..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0d111a] border border-[#242938] text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#21e786]/50"
            />
          </div>
        </div>
      </div>

      {/* Live Predictions, High-Return Slips & Outcomes */}
      <CricketSlipsSection />

      {/* Matches Feed */}
      {cricketQuery.isLoading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner label="Loading live international & domestic cricket intelligence..." />
        </div>
      ) : cricketQuery.isError ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-300">
          Unable to load cricket feed right now. Please click Refresh Live to retry.
        </div>
      ) : groupedByLeague.length === 0 ? (
        <div className="rounded-xl border border-[#242938] bg-[#111520] p-8 text-center text-sm text-slate-400">
          No cricket matches match the current filters. Try switching Scope to <span className="text-white font-medium">All</span> or Format to <span className="text-white font-medium">All Formats</span>.
        </div>
      ) : (
        <div className="space-y-5">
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
                <span className="text-[11px] text-slate-400">
                  {group.matches.length} {group.matches.length === 1 ? 'match' : 'matches'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4">
                {group.matches.map((m) => (
                  <button
                    key={m.event_id}
                    type="button"
                    onClick={() => setSelectedMatch(m)}
                    className="text-left rounded-xl border border-[#242938] bg-[#0e121b] hover:border-[#21e786]/40 p-4 space-y-3 transition-all"
                  >
                    {/* Card Top Meta */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${formatBadgeColor(m.format)}`}>
                          {m.format_label}
                        </span>
                        {m.status === 'LIVE' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            LIVE
                          </span>
                        ) : m.status === 'FINISHED' ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700">
                            FINAL
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-sky-500/10 text-sky-300 border border-sky-500/25">
                            {formatLocalTime(m.start_time_utc)}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 truncate max-w-[160px]">
                        {m.venue.city || m.venue.country || m.status_detail}
                      </span>
                    </div>

                    {/* Teams & Scores */}
                    <div className="space-y-2">
                      {[m.home_team, m.away_team].map((team, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <CricketTeamAvatar
                              logo={team.logo}
                              name={team.name}
                              shortName={team.short_name}
                            />
                            <span
                              className={`text-sm truncate ${
                                team.winner ? 'font-bold text-[#21e786]' : 'font-semibold text-slate-100'
                              }`}
                            >
                              {team.name}
                            </span>
                          </div>
                          <span className="text-xs font-mono text-slate-200 tabular-nums shrink-0">
                            {team.score || '—'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Status Note */}
                    <div className="text-[11px] text-slate-400 truncate">
                      {m.status_summary}
                    </div>

                    {/* Probability Bar */}
                    <div className="space-y-1.5 pt-2 border-t border-[#1e2433]">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-emerald-400 font-semibold tabular-nums">
                          {m.home_team.short_name} {m.intelligence.home_win_prob}%
                        </span>
                        {m.intelligence.draw_prob > 0 && (
                          <span className="text-amber-300 font-medium tabular-nums">
                            Draw {m.intelligence.draw_prob}%
                          </span>
                        )}
                        <span className="text-sky-400 font-semibold tabular-nums">
                          {m.away_team.short_name} {m.intelligence.away_win_prob}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
                        <div
                          className="bg-emerald-500 h-full"
                          style={{ width: `${m.intelligence.home_win_prob}%` }}
                        />
                        {m.intelligence.draw_prob > 0 && (
                          <div
                            className="bg-amber-400 h-full"
                            style={{ width: `${m.intelligence.draw_prob}%` }}
                          />
                        )}
                        <div
                          className="bg-sky-500 h-full"
                          style={{ width: `${m.intelligence.away_win_prob}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="truncate">{m.intelligence.tactical_edge}</span>
                        <span className="font-mono text-slate-300 shrink-0 ml-2">
                          {m.intelligence.projected_total}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Tracked Tournaments Directory */}
      <TournamentFuturesSection sport="cricket" />

      <section id="cricket-tournaments" className="rounded-xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white">
            Tracked International &amp; Main Domestic Tournaments
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Coverage across ICC Tests, ODIs, T20Is and premier global franchise &amp; first-class competitions.
          </p>
        </div>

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

      {/* Match Detail Modal */}
      {selectedMatch && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedMatch(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${formatBadgeColor(selectedMatch.format)}`}>
                    {selectedMatch.format_label}
                  </span>
                  <span className="text-[11px] text-slate-400">{selectedMatch.league.name}</span>
                </div>
                <h3 className="text-base font-bold text-white mt-1">{selectedMatch.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMatch(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#1e2433]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0e121b] border border-[#242938] p-4 space-y-2.5">
              {[selectedMatch.home_team, selectedMatch.away_team].map((team, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">{team.name}</span>
                  <span className="text-sm font-mono text-white">{team.score || 'Yet to bat'}</span>
                </div>
              ))}
              <div className="text-xs text-slate-400 pt-1 border-t border-[#1e2433]">
                {selectedMatch.status_summary}
              </div>
            </div>

            <div className="rounded-xl bg-[#161b28] border border-[#242938] p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#21e786]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{selectedMatch.intelligence.model_basis}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="rounded-lg bg-[#0e121b] p-2">
                  <div className="text-[10px] text-slate-400">{selectedMatch.home_team.short_name}</div>
                  <div className="text-sm font-bold text-emerald-400 tabular-nums">
                    {selectedMatch.intelligence.home_win_prob}%
                  </div>
                </div>
                <div className="rounded-lg bg-[#0e121b] p-2">
                  <div className="text-[10px] text-slate-400">
                    {selectedMatch.intelligence.draw_prob > 0 ? 'Draw' : 'Projected'}
                  </div>
                  <div className="text-xs font-semibold text-amber-300 tabular-nums mt-0.5">
                    {selectedMatch.intelligence.draw_prob > 0
                      ? `${selectedMatch.intelligence.draw_prob}%`
                      : selectedMatch.intelligence.projected_total}
                  </div>
                </div>
                <div className="rounded-lg bg-[#0e121b] p-2">
                  <div className="text-[10px] text-slate-400">{selectedMatch.away_team.short_name}</div>
                  <div className="text-sm font-bold text-sky-400 tabular-nums">
                    {selectedMatch.intelligence.away_win_prob}%
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-300 pt-1">
                Tactical Edge: {selectedMatch.intelligence.tactical_edge}
              </p>
              {selectedMatch.status !== 'FINISHED' && (() => {
                const hp = selectedMatch.intelligence.home_win_prob;
                const ap = selectedMatch.intelligence.away_win_prob;
                const isHomeFav = hp >= ap;
                const favName = isHomeFav ? selectedMatch.home_team.name : selectedMatch.away_team.name;
                const favProb = Math.max(5, Math.min(96, isHomeFav ? hp : ap));
                const favOdds = Number(Math.max(1.04, (100 / favProb) * 0.96).toFixed(2));
                const legId = `cricket-${selectedMatch.event_id}`;
                return (
                  <button
                    type="button"
                    onClick={() =>
                      toggleLeg({
                        id: legId,
                        sport: 'cricket',
                        match_id: Number(selectedMatch.event_id) || 0,
                        fixture: selectedMatch.name,
                        league: `${selectedMatch.format_label} · ${selectedMatch.league.name}`,
                        market: 'Match Winner',
                        pick: `${favName} Win`,
                        odds: favOdds,
                        probability: favProb / 100,
                        ev_edge: selectedMatch.intelligence.tactical_edge,
                        kickoff_utc: selectedMatch.start_time_utc,
                      })
                    }
                    className={`w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      hasLeg(legId)
                        ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
                        : 'bg-[#21e786] text-[#090d16] border-[#21e786] hover:bg-[#1ad478]'
                    }`}
                  >
                    {hasLeg(legId) ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added to Custom Slip</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add {favName} Win (@{favOdds.toFixed(2)}) to Custom Slip</span>
                      </>
                    )}
                  </button>
                );
              })()}
            </div>

            {selectedMatch.venue.name && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {selectedMatch.venue.name}
                  {selectedMatch.venue.city ? `, ${selectedMatch.venue.city}` : ''}
                  {selectedMatch.venue.country ? ` (${selectedMatch.venue.country})` : ''}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
