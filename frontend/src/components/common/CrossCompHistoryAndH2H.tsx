import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Swords, Layers } from 'lucide-react';
import { TeamLogo } from './TeamLogo';

export interface CompSummaryItem {
  name: string;
  code: string;
  group: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  ppg: number;
  btts_pct: number;
  over_25_pct: number;
}

export interface AllCompMatchItem {
  match_id?: number | null;
  espn_event_id?: string | null;
  date: string;
  competition: string;
  competition_group: string;
  venue: 'HOME' | 'AWAY';
  opponent_name: string;
  opponent_logo?: string | null;
  score: string;
  team_goals: number;
  opponent_goals: number;
  result: 'W' | 'D' | 'L';
  corners_for?: number | null;
  corners_against?: number | null;
}

export interface TeamAllCompHistoryBlock {
  summary: {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    gf: number;
    ga: number;
    ppg: number;
    win_rate_pct: number;
    btts_pct: number;
    over_15_pct: number;
    over_25_pct: number;
    clean_sheet_pct: number;
    form: string[];
  };
  competitions: CompSummaryItem[];
  matches: AllCompMatchItem[];
}

export interface CrossCompH2HPayload {
  home_club: { id: number; name: string; logo_url?: string | null };
  away_club: { id: number; name: string; logo_url?: string | null };
  summary: {
    total_meetings: number;
    home_wins: number;
    draws: number;
    away_wins: number;
    home_goals: number;
    away_goals: number;
    avg_total_goals: number;
    btts_pct: number;
    over_15_pct: number;
    over_25_pct: number;
  };
  competitions_breakdown: Array<{
    competition: string;
    group: string;
    played: number;
    home_wins: number;
    draws: number;
    away_wins: number;
  }>;
  h2h_matches: Array<{
    match_id?: number | null;
    date: string;
    competition: string;
    competition_group: string;
    home_team: string;
    away_team: string;
    home_score: number;
    away_score: number;
    winner: 'HOME_CLUB' | 'DRAW' | 'AWAY_CLUB';
  }>;
  home_history: TeamAllCompHistoryBlock;
  away_history: TeamAllCompHistoryBlock;
}

const GROUP_OPTIONS = [
  { key: 'ALL', label: 'All Competitions' },
  { key: 'LEAGUE', label: 'Domestic League' },
  { key: 'CONTINENTAL', label: 'UCL / Europe' },
  { key: 'CUP', label: 'Domestic Cups' },
] as const;

const groupBadgeStyle = (group: string) => {
  if (group === 'CONTINENTAL') return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
  if (group === 'CUP') return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  if (group === 'FRIENDLY') return 'bg-slate-700/40 text-slate-300 border-slate-600';
  return 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/30';
};

export const CrossCompHistoryAndH2H: React.FC<{ data: CrossCompH2HPayload }> = ({ data }) => {
  const navigate = useNavigate();
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'LEAGUE' | 'CONTINENTAL' | 'CUP'>('ALL');
  const [compFilter, setCompFilter] = useState<string>('ALL');

  const filteredH2H = useMemo(() => {
    return (data.h2h_matches || []).filter((m) => {
      if (groupFilter !== 'ALL' && m.competition_group !== groupFilter) return false;
      if (compFilter !== 'ALL' && m.competition !== compFilter) return false;
      return true;
    });
  }, [data.h2h_matches, groupFilter, compFilter]);

  const filterTeamMatches = (list: AllCompMatchItem[]) =>
    list.filter((m) => {
      if (groupFilter !== 'ALL' && m.competition_group !== groupFilter) return false;
      if (compFilter !== 'ALL' && m.competition !== compFilter) return false;
      return true;
    });

  const homeMatchesFiltered = useMemo(
    () => filterTeamMatches(data.home_history.matches || []).slice(0, 25),
    [data.home_history.matches, groupFilter, compFilter]
  );
  const awayMatchesFiltered = useMemo(
    () => filterTeamMatches(data.away_history.matches || []).slice(0, 25),
    [data.away_history.matches, groupFilter, compFilter]
  );

  const hasMeetings = data.summary.total_meetings > 0;
  const tot = Math.max(1, data.summary.total_meetings);
  const hwPct = hasMeetings ? Math.round((data.summary.home_wins / tot) * 100) : 0;
  const drPct = hasMeetings ? Math.round((data.summary.draws / tot) * 100) : 0;
  const awPct = hasMeetings ? Math.max(0, 100 - hwPct - drPct) : 0;

  return (
    <div className="space-y-6">
      {/* Scope Filter Bar */}
      <div className="rounded-2xl border border-[#2A2A32] bg-[#141824] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono text-slate-300">
          <Layers className="w-4 h-4 text-[#C2FF38]" />
          <span className="font-bold uppercase tracking-wider">Competition Scope:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {GROUP_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              onClick={() => {
                setGroupFilter(opt.key);
                setCompFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all border ${
                groupFilter === opt.key
                  ? 'bg-[#C2FF38] text-[#0B101C] border-[#C2FF38] font-bold'
                  : 'bg-[#0b0e14] text-slate-300 border-[#232b3d] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. HEAD-TO-HEAD ACROSS ALL COMPETITIONS */}
      <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30">
              <Swords className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-base font-bold text-white font-sans">
                Head-to-Head Across All Competitions
              </h3>
              <p className="text-xs text-slate-400 font-sans">
                Combined league, domestic cup, Super Cup &amp; UEFA meetings between {data.home_club.name} and {data.away_club.name}.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#0b0e14] border border-[#2A2A32] text-xs font-mono text-[#C2FF38] font-bold self-start">
            {data.summary.total_meetings} Recorded Clashes
          </span>
        </div>

        {/* H2H Dominance Bar + KPIs */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-sans font-bold">
            <span className="flex items-center gap-2 text-[#C2FF38]">
              <TeamLogo teamName={data.home_club.name} logoUrl={data.home_club.logo_url} size="sm" />
              <span>
                {data.home_club.name}: {data.summary.home_wins}W ({hwPct}%)
              </span>
            </span>
            <span className="text-amber-300 font-mono">{data.summary.draws} Draws</span>
            <span className="flex items-center gap-2 text-cyan-300">
              <span>
                {data.away_club.name}: {data.summary.away_wins}W ({awPct}%)
              </span>
              <TeamLogo teamName={data.away_club.name} logoUrl={data.away_club.logo_url} size="sm" />
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[#0b0e14] overflow-hidden flex border border-[#232b3d]">
            {data.summary.total_meetings > 0 ? (
              <>
                <div className="h-full bg-[#C2FF38]" style={{ width: `${hwPct}%` }} />
                <div className="h-full bg-amber-400" style={{ width: `${drPct}%` }} />
                <div className="h-full bg-cyan-400" style={{ width: `${awPct}%` }} />
              </>
            ) : (
              <div className="h-full w-full bg-[#1D1D22]" />
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 font-mono text-center">
            <div className="p-2.5 rounded-xl bg-[#0e121a] border border-[#202738]">
              <div className="text-[10px] text-slate-400 uppercase">H2H Goals</div>
              <div className="text-sm font-bold text-white">
                {data.summary.home_goals} - {data.summary.away_goals}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0e121a] border border-[#202738]">
              <div className="text-[10px] text-slate-400 uppercase">Avg Goals / Clash</div>
              <div className="text-sm font-bold text-[#C2FF38]">{data.summary.avg_total_goals}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0e121a] border border-[#202738]">
              <div className="text-[10px] text-slate-400 uppercase">H2H BTTS Yes</div>
              <div className="text-sm font-bold text-amber-300">{data.summary.btts_pct}%</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#0e121a] border border-[#202738]">
              <div className="text-[10px] text-slate-400 uppercase">H2H Over 2.5</div>
              <div className="text-sm font-bold text-cyan-300">{data.summary.over_25_pct}%</div>
            </div>
          </div>
        </div>

        {/* H2H By Competition Chips */}
        {data.competitions_breakdown.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={() => setCompFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border ${
                compFilter === 'ALL'
                  ? 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/40 font-bold'
                  : 'bg-[#0b0e14] text-slate-400 border-[#232b3d]'
              }`}
            >
              All ({data.summary.total_meetings})
            </button>
            {data.competitions_breakdown.map((cb) => (
              <button
                key={cb.competition}
                onClick={() => setCompFilter(cb.competition)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                  compFilter === cb.competition
                    ? 'bg-amber-400/20 text-amber-300 border-amber-400/40 font-bold'
                    : 'bg-[#0b0e14] text-slate-300 border-[#232b3d] hover:border-slate-500'
                }`}
              >
                {cb.competition}: {cb.home_wins}W-{cb.draws}D-{cb.away_wins}W ({cb.played})
              </button>
            ))}
          </div>
        )}

        {/* H2H Matches Table */}
        {filteredH2H.length === 0 ? (
          <div className="p-6 rounded-xl bg-[#0e121a] border border-[#202738] text-center text-xs text-slate-400 font-sans">
            No head-to-head meetings recorded for this competition filter over the available season history.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#202738]">
            <table className="w-full text-xs font-mono">
              <thead className="bg-[#0e121a] text-slate-400 text-[10px] uppercase">
                <tr>
                  <th className="py-2.5 px-3 text-left">Date</th>
                  <th className="py-2.5 px-3 text-left">Competition</th>
                  <th className="py-2.5 px-3 text-left">Fixture</th>
                  <th className="py-2.5 px-3 text-center">FT Score</th>
                  <th className="py-2.5 px-3 text-right">Winner</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1d2332] bg-[#111520]">
                {filteredH2H.map((m, idx) => (
                  <tr
                    key={`${m.date}-${idx}`}
                    onClick={() => m.match_id && navigate(`/matches/${m.match_id}`)}
                    className={m.match_id ? 'hover:bg-[#181e2c] cursor-pointer transition-colors' : ''}
                  >
                    <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                      {m.date ? m.date.slice(0, 10) : '—'}
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] border ${groupBadgeStyle(m.competition_group)}`}>
                        {m.competition}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-white font-sans font-medium">
                      {m.home_team} <span className="text-slate-500">vs</span> {m.away_team}
                    </td>
                    <td className="py-2 px-3 text-center font-bold text-white">
                      {m.home_score} - {m.away_score}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.winner === 'HOME_CLUB'
                            ? 'bg-[#C2FF38]/15 text-[#C2FF38]'
                            : m.winner === 'AWAY_CLUB'
                            ? 'bg-cyan-500/15 text-cyan-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {m.winner === 'HOME_CLUB'
                          ? data.home_club.name
                          : m.winner === 'AWAY_CLUB'
                          ? data.away_club.name
                          : 'Draw'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. RESPECTIVE CLUBS ALL-COMPETITIONS RECORD & MATCH HISTORY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {[
          { club: data.home_club, hist: data.home_history, matches: homeMatchesFiltered, accent: 'text-[#C2FF38]' },
          { club: data.away_club, hist: data.away_history, matches: awayMatchesFiltered, accent: 'text-cyan-300' },
        ].map(({ club, hist, matches, accent }) => (
          <div key={club.id} className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#2A2A32]">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamLogo teamName={club.name} logoUrl={club.logo_url} size="md" />
                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-bold text-white font-sans truncate">{club.name}</h4>
                  <div className="text-[11px] font-mono text-slate-400">
                    All Comps: {hist.summary.wins}W-{hist.summary.draws}D-{hist.summary.losses}L ({hist.summary.ppg} PPG • BTTS {hist.summary.btts_pct}%)
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {hist.summary.form.slice(0, 5).map((f, fIdx) => (
                  <span
                    key={fIdx}
                    className={`w-5 h-5 rounded flex items-center justify-center text-[10px] font-mono font-bold ${
                      f === 'W'
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : f === 'D'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-rose-500/20 text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {f}
                  </span>
                ))}
              </div>
            </div>

            {/* Per-Competition Breakdown Chips */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {hist.competitions
                .filter((c) => groupFilter === 'ALL' || c.group === groupFilter)
                .slice(0, 6)
                .map((comp) => (
                  <div
                    key={comp.name}
                    className="p-2.5 rounded-xl bg-[#0e121a] border border-[#202738] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white font-sans truncate">{comp.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {comp.played}P • {comp.gf}:{comp.ga} • O2.5 {comp.over_25_pct}%
                      </div>
                    </div>
                    <div className={`text-right font-mono font-bold shrink-0 ${accent}`}>
                      <div>
                        {comp.wins}W-{comp.draws}D-{comp.losses}L
                      </div>
                      <div className="text-[10px] text-slate-400">{comp.ppg} PPG</div>
                    </div>
                  </div>
                ))}
            </div>

            {/* Game-by-Game Match History Across Leagues & Cups */}
            <div className="overflow-x-auto max-h-[360px] overflow-y-auto rounded-xl border border-[#202738]">
              <table className="w-full text-xs font-mono">
                <thead className="bg-[#0e121a] text-slate-400 text-[10px] uppercase sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2.5 text-left">Res</th>
                    <th className="py-2 px-2.5 text-left">Competition</th>
                    <th className="py-2 px-2.5 text-left">Opponent</th>
                    <th className="py-2 px-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1d2332] bg-[#111520]">
                  {matches.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-400 font-sans">
                        No matches found for selected filter.
                      </td>
                    </tr>
                  ) : (
                    matches.map((m, idx) => (
                      <tr
                        key={`${m.date}-${idx}`}
                        onClick={() => m.match_id && navigate(`/matches/${m.match_id}`)}
                        className={m.match_id ? 'hover:bg-[#181e2c] cursor-pointer' : ''}
                      >
                        <td className="py-2 px-2.5 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                              m.result === 'W'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : m.result === 'D'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {m.result}
                          </span>
                          <span className="ml-1 text-[10px] text-slate-500">
                            {m.venue === 'HOME' ? 'H' : 'A'}
                          </span>
                        </td>
                        <td className="py-2 px-2.5">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] border whitespace-nowrap ${groupBadgeStyle(m.competition_group)}`}>
                            {m.competition}
                          </span>
                          <div className="text-[9px] text-slate-500 mt-0.5">
                            {m.date ? m.date.slice(0, 10) : ''}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-white font-sans truncate max-w-[140px]">
                          {m.opponent_name}
                        </td>
                        <td className="py-2 px-2.5 text-right font-bold text-white whitespace-nowrap">
                          {m.score}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
