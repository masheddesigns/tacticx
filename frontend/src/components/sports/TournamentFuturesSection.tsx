import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Award, Crown, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { apiClient } from '../../api/client';
import { LeagueLogo } from '../common/LeagueLogo';

export interface TournamentFuturesSectionProps {
  sport: 'football' | 'cricket';
}

export const TournamentFuturesSection: React.FC<TournamentFuturesSectionProps> = ({ sport }) => {
  const [selectedFootballLeague, setSelectedFootballLeague] = useState<string>('EPL');
  const [selectedCricketTournament, setSelectedCricketTournament] = useState<string>('ipl');
  const [showAllRows, setShowAllRows] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [tableSort, setTableSort] = useState<'rank' | 'proj_pts' | 'title_prob' | 'top4_prob' | 'name'>('rank');

  const query = useQuery({
    queryKey: ['tournament-futures', sport, sport === 'football' ? selectedFootballLeague : selectedCricketTournament],
    queryFn: ({ signal }) =>
      sport === 'football'
        ? apiClient.getFootballFutures(selectedFootballLeague, signal)
        : apiClient.getCricketFutures(selectedCricketTournament, signal),
    staleTime: 120_000,
  });

  const data = query.data;
  const standings = data?.standings || [];
  const filteredAndSortedStandings = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = q
      ? standings.filter((r) => r.team_name.toLowerCase().includes(q))
      : [...standings];
    list.sort((a, b) => {
      if (tableSort === 'proj_pts') return b.projected_points - a.projected_points;
      if (tableSort === 'title_prob') return b.title_prob - a.title_prob;
      if (tableSort === 'top4_prob') return b.top4_prob - a.top4_prob;
      if (tableSort === 'name') return a.team_name.localeCompare(b.team_name);
      return a.rank - b.rank;
    });
    return list;
  }, [standings, tableSearch, tableSort]);
  const displayedStandings = showAllRows || tableSearch.trim()
    ? filteredAndSortedStandings
    : filteredAndSortedStandings.slice(0, 8);
  const champion = data?.champion_favorite;
  const top4 = data?.top4_locks || [];

  return (
    <section
      id={sport === 'football' ? 'football-futures' : 'cricket-futures'}
      className="rounded-xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-300" />
            <h2 className="text-base font-bold text-white">
              {sport === 'football'
                ? 'Football Tournament Winners & Top-4 Finish Forecast'
                : 'Cricket Tournament Winners & Top-4 Playoff Forecast'}
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            400-iteration Monte Carlo season simulation combining multi-season Elo, recent L5 form &amp; remaining fixtures.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#161b28] border border-[#2A2A32] text-slate-300">
          {sport === 'football' && data?.league?.code && (
            <LeagueLogo league={data.league.code} size="xs" />
          )}
          <span>
            {data?.league?.name || data?.tournament?.name || (sport === 'football' ? selectedFootballLeague : selectedCricketTournament)}
          </span>
        </span>
      </div>

      {/* Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {sport === 'football'
          ? (data?.available_leagues || [
              { code: 'EPL', name: 'Premier League' },
              { code: 'LA_LIGA', name: 'La Liga' },
              { code: 'SERIE_A', name: 'Serie A' },
              { code: 'BUNDESLIGA', name: 'Bundesliga' },
              { code: 'LIGUE_1', name: 'Ligue 1' },
              { code: 'UCL', name: 'UEFA Champions League' },
              { code: 'SAUDI_PRO', name: 'Saudi Pro League' },
              { code: 'MLS', name: 'MLS' },
              { code: 'J_LEAGUE', name: 'J.League' },
            ]).map((lg) => (
              <button
                key={lg.code}
                type="button"
                onClick={() => setSelectedFootballLeague(lg.code)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  selectedFootballLeague === lg.code
                    ? 'bg-[#C2FF38]/20 text-[#C2FF38] border-[#C2FF38]/40'
                    : 'bg-[#0e121b] text-slate-400 border-[#2A2A32] hover:text-white'
                }`}
              >
                <LeagueLogo league={lg.code} size="xs" />
                <span>{lg.name}</span>
              </button>
            ))
          : (data?.available_tournaments || [
              { id: 'ipl', short_name: 'IPL' },
              { id: 'icc_tests', short_name: 'ICC Tests' },
              { id: 'icc_odi', short_name: 'ICC ODIs' },
              { id: 'icc_t20i', short_name: 'ICC T20Is' },
              { id: 'bbl', short_name: 'BBL' },
              { id: 'psl', short_name: 'PSL' },
              { id: 'sa20', short_name: 'SA20' },
              { id: 'ilt20', short_name: 'ILT20' },
              { id: 'smat', short_name: 'SMAT' },
              { id: 'sheffield_shield', short_name: 'Sheffield Shield' },
            ]).map((t: any) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedCricketTournament(t.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                  selectedCricketTournament === t.id
                    ? 'bg-[#C2FF38]/20 text-[#C2FF38] border-[#C2FF38]/40'
                    : 'bg-[#0e121b] text-slate-400 border-[#2A2A32] hover:text-white'
                }`}
              >
                {t.short_name || t.name}
              </button>
            ))}
      </div>

      {query.isLoading ? (
        <div className="py-6 text-center text-xs text-slate-400">
          Simulating season outcomes &amp; Top-4 probabilities...
        </div>
      ) : standings.length === 0 ? (
        <div className="py-4 text-xs text-slate-400">
          Insufficient match history to simulate this competition yet.
        </div>
      ) : (
        <>
          {/* Champion & Top-4 Highlights */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {champion && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    <Crown className="w-3.5 h-3.5" />
                    <span>Projected Tournament Winner</span>
                  </div>
                  <div className="text-base font-bold text-white">
                    {sport === 'football' && champion.team_id ? (
                      <Link
                        to={`/teams/${champion.team_id}`}
                        className="hover:text-[#C2FF38] hover:underline transition-colors"
                      >
                        {champion.team_name}
                      </Link>
                    ) : (
                      champion.team_name
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Projected {champion.projected_points} pts · Rating {champion.strength_rating}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-extrabold text-amber-300 tabular-nums">
                    {champion.title_prob}%
                  </div>
                  <div className="text-[10px] text-slate-400">Title Probability</div>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#C2FF38]/25 bg-[#C2FF38]/5 p-3.5 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#C2FF38]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Projected Top-4 Finishes</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {top4.map((t) => (
                  <div
                    key={t.team_name}
                    className="flex items-center justify-between rounded-lg bg-[#0B101C] border border-[#2A2A32] px-2.5 py-1.5 text-xs"
                  >
                    {sport === 'football' && t.team_id ? (
                      <Link
                        to={`/teams/${t.team_id}`}
                        className="font-medium text-slate-100 hover:text-[#C2FF38] hover:underline truncate mr-2 transition-colors"
                      >
                        {t.rank}. {t.team_name}
                      </Link>
                    ) : (
                      <span className="font-medium text-slate-100 truncate mr-2">
                        {t.rank}. {t.team_name}
                      </span>
                    )}
                    <span className="font-mono font-semibold text-[#C2FF38] shrink-0">
                      {t.top4_prob}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Table Search & Sort Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search team in table..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#C2FF38]"
              />
            </div>

            <select
              value={tableSort}
              onChange={(e) => setTableSort(e.target.value as typeof tableSort)}
              aria-label="Sort standings table"
              className="bg-[#0B101C] border border-[#2A2A32] rounded-lg px-2.5 py-1.5 text-xs font-mono text-zinc-200 focus:outline-none focus:border-[#C2FF38] cursor-pointer"
            >
              <option value="rank">Sort: Table Rank</option>
              <option value="proj_pts">Sort: Projected Pts</option>
              <option value="title_prob">Sort: Winner %</option>
              <option value="top4_prob">Sort: Top-4 %</option>
              <option value="name">Sort: Name (A-Z)</option>
            </select>
          </div>

          {/* Standings & Probabilities Table */}
          <div className="overflow-x-auto rounded-xl border border-[#2A2A32] bg-[#0B101C]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#2A2A32] text-[10px] uppercase tracking-wider text-slate-400 bg-[#141417]">
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Team</th>
                  {sport === 'football' && <th className="py-2.5 px-2 text-center">P</th>}
                  {sport === 'football' && <th className="py-2.5 px-2 text-center">Pts</th>}
                  <th className="py-2.5 px-2 text-center">Proj Pts</th>
                  <th className="py-2.5 px-3 w-32">Winner %</th>
                  <th className="py-2.5 px-3 w-32">Top-4 %</th>
                  <th className="py-2.5 px-3">Form</th>
                  <th className="py-2.5 px-3">Best Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2030]">
                {displayedStandings.map((row) => (
                  <tr key={row.team_name} className="hover:bg-[#1D1D22]/60 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-400">{row.rank}</td>
                    <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {row.rank <= 4 && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C2FF38]" title="Top-4 Zone" />
                        )}
                        {sport === 'football' && row.team_id ? (
                          <Link
                            to={`/teams/${row.team_id}`}
                            className="hover:text-[#C2FF38] hover:underline transition-colors"
                          >
                            {row.team_name}
                          </Link>
                        ) : (
                          <span>{row.team_name}</span>
                        )}
                      </div>
                    </td>
                    {sport === 'football' && (
                      <td className="py-2.5 px-2 text-center font-mono text-slate-300">{row.played ?? 0}</td>
                    )}
                    {sport === 'football' && (
                      <td className="py-2.5 px-2 text-center font-mono text-slate-200 font-semibold">
                        {row.points ?? 0}
                      </td>
                    )}
                    <td className="py-2.5 px-2 text-center font-mono text-sky-300 font-semibold">
                      {row.projected_points}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-[#1D1D22] overflow-hidden">
                          <div
                            className="h-full bg-amber-400"
                            style={{ width: `${Math.min(100, row.title_prob)}%` }}
                          />
                        </div>
                        <span className="font-mono text-amber-300 w-10 text-right tabular-nums">
                          {row.title_prob}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-[#1D1D22] overflow-hidden">
                          <div
                            className="h-full bg-[#C2FF38]"
                            style={{ width: `${Math.min(100, row.top4_prob)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[#C2FF38] w-10 text-right tabular-nums">
                          {row.top4_prob}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      <div className="inline-flex items-center gap-0.5">
                        {(row.form_l5 || '').split('').map((ch, idx) => (
                          <span
                            key={idx}
                            className={`w-4 h-4 rounded flex items-center justify-center text-[9px] font-bold ${
                              ch === 'W'
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : ch === 'D'
                                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : ch === 'L'
                                ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400'
                                : 'bg-surface-cardMuted text-slate-400'
                            }`}
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 whitespace-nowrap">
                        <TrendingUp className="w-3 h-3 text-[#C2FF38]" />
                        {row.best_outcome}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {standings.length > 8 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllRows(!showAllRows)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-[#161b28] text-slate-300 border border-[#2A2A32] hover:text-white"
              >
                <Award className="w-3.5 h-3.5 text-[#C2FF38]" />
                <span>{showAllRows ? 'Show Top 8' : `Show All ${standings.length} Teams`}</span>
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
