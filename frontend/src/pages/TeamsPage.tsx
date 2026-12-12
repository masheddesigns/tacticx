import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, TrendingUp, Activity, Calendar, Flag, Swords, Layers, Globe, Trophy } from 'lucide-react';
import { TeamListItem, TeamProfileResponse } from '../api/types';
import { useTeamWeaknessProfile } from '../api/queries';
import { TeamWeaknessCard } from '../components/teams/TeamWeaknessCard';
import { TeamLogo } from '../components/common/TeamLogo';
import { LeagueLogo } from '../components/common/LeagueLogo';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { TxCard, TxSearchInput, TxTabBar } from '../components/ui/DesignSystem';
import { formatDateTime } from '../lib/utils';
import {
  CrossCompHistoryAndH2H,
  CrossCompH2HPayload,
  TeamAllCompHistoryBlock,
} from '../components/common/CrossCompHistoryAndH2H';

const LEAGUE_TABS = [
  { code: '', label: 'All Clubs' },
  { code: 'EPL', label: 'Premier League' },
  { code: 'LA_LIGA', label: 'La Liga' },
  { code: 'SERIE_A', label: 'Serie A' },
  { code: 'BUNDESLIGA', label: 'Bundesliga' },
  { code: 'LIGUE_1', label: 'Ligue 1' },
  { code: 'UCL', label: 'Champions League' },
  { code: 'UEL', label: 'Europa League' },
  { code: 'ACL_ELITE', label: 'ACL Elite (Asia)' },
  { code: 'ACL_TWO', label: 'ACL Two (Asia)' },
  { code: 'SAUDI_PRO', label: 'Saudi Pro League' },
  { code: 'J_LEAGUE', label: 'Japanese J.League' },
  { code: 'CHN_CSL', label: 'Chinese Super League' },
  { code: 'AUS_ALEAGUE', label: 'Australian A-League' },
  { code: 'ISL', label: 'ISL' },
  { code: 'BRA_SERIE_A', label: 'Brasileirão' },
  { code: 'LIGA_ARG', label: 'Liga Argentina' },
  { code: 'LIGA_MX', label: 'Liga MX' },
  { code: 'COL_PRIMERA_A', label: 'Colombia Primera A' },
  { code: 'RSA_PSL', label: 'South Africa PSL' },
  { code: 'CAF_CL', label: 'CAF Champions League' },
];

interface PowerRankingRow {
  rank: number;
  global_rank: number;
  team_id: number;
  team_name: string;
  logo: string;
  league_code: string;
  league_name: string;
  region: 'europe' | 'asia' | 'americas' | 'africa';
  season_type: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  ppg: number;
  gd_per_game: number;
  win_pct: number;
  elo: number;
  power_score: number;
  form_l5: string;
}

interface PowerRankingsPayload {
  region: string;
  total: number;
  region_counts: { all: number; europe: number; asia: number; americas: number; africa: number };
  methodology: Record<string, string>;
  rankings: PowerRankingRow[];
}

const REGION_TABS: Array<{ id: 'all' | 'europe' | 'asia' | 'americas' | 'africa'; label: string }> = [
  { id: 'all', label: 'All Tracked' },
  { id: 'europe', label: 'Europe' },
  { id: 'asia', label: 'Asia' },
  { id: 'americas', label: 'Americas' },
  { id: 'africa', label: 'Africa' },
];

export const TeamsPage: React.FC = () => {
  const { teamId } = useParams<{ teamId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const urlQuery = searchParams.get('q') || '';
  const [pageMode, setPageMode] = useState<'DOSSIERS' | 'RANKINGS'>(
    searchParams.get('view') === 'rankings' ? 'RANKINGS' : 'DOSSIERS'
  );
  const [rankingRegion, setRankingRegion] = useState<'all' | 'europe' | 'asia' | 'americas' | 'africa'>('europe');
  const [selectedLeague, setSelectedLeague] = useState<string>(urlQuery ? '' : 'EPL');
  const [searchQuery, setSearchQuery] = useState<string>(urlQuery);
  const [activeTeamId, setActiveTeamId] = useState<number | null>(
    teamId ? Number(teamId) : null
  );
  const [clubViewTab, setClubViewTab] = useState<'DOSSIER' | 'ANALYZER' | 'ALL_COMPS' | 'H2H'>('DOSSIER');
  const [compGroupFilter, setCompGroupFilter] = useState<'ALL' | 'LEAGUE' | 'CONTINENTAL' | 'CUP'>('ALL');
  const [h2hOpponentId, setH2hOpponentId] = useState<number | null>(null);
  const [clubSort, setClubSort] = useState<'ppg' | 'goals_for' | 'goals_against' | 'played' | 'name'>('ppg');
  const [rankingSortKey, setRankingSortKey] = useState<
    'power_score' | 'elo' | 'ppg' | 'gd_per_game' | 'played' | 'won' | 'drawn' | 'lost' | 'win_pct' | 'team_name' | 'league_name' | 'rank'
  >('power_score');
  const [rankingSortDir, setRankingSortDir] = useState<'asc' | 'desc'>('desc');

  const handleRankingSort = (
    key: 'power_score' | 'elo' | 'ppg' | 'gd_per_game' | 'played' | 'won' | 'drawn' | 'lost' | 'win_pct' | 'team_name' | 'league_name' | 'rank'
  ) => {
    if (rankingSortKey === key) {
      setRankingSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setRankingSortKey(key);
      setRankingSortDir(key === 'team_name' || key === 'league_name' || key === 'rank' ? 'asc' : 'desc');
    }
  };

  useEffect(() => {
    if (searchParams.get('view') === 'rankings') {
      setPageMode('RANKINGS');
    }
  }, [searchParams]);

  useEffect(() => {
    if (teamId) setActiveTeamId(Number(teamId));
  }, [teamId]);

  useEffect(() => {
    if (urlQuery) {
      setSelectedLeague('');
      setSearchQuery(urlQuery);
      if (!teamId) setActiveTeamId(null);
    }
  }, [urlQuery, teamId]);

  const { data: teamsData, isLoading: loadingList } = useQuery<{ data: TeamListItem[]; total: number }>({
    queryKey: ['teams-list', selectedLeague, searchQuery],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedLeague) params.set('league', selectedLeague);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      params.set('limit', '100');
      const res = await fetch(`/api/v1/clubs?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load teams');
      return res.json();
    },
  });

  const { data: rankingsData, isLoading: loadingRankings } = useQuery<PowerRankingsPayload>({
    queryKey: ['clubs-power-rankings', rankingRegion, searchQuery],
    enabled: pageMode === 'RANKINGS',
    queryFn: async () => {
      const params = new URLSearchParams({
        region: rankingRegion,
        min_played: '3',
        limit: '300',
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await fetch(`/api/v1/clubs/power-rankings?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load power rankings');
      return res.json();
    },
    staleTime: 60_000,
  });

  const clubs = useMemo(() => teamsData?.data || [], [teamsData]);

  const sortedRankings = useMemo(() => {
    const list = [...(rankingsData?.rankings || [])];
    const dir = rankingSortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      if (rankingSortKey === 'team_name') return dir * a.team_name.localeCompare(b.team_name);
      if (rankingSortKey === 'league_name') return dir * a.league_name.localeCompare(b.league_name);
      return dir * ((a[rankingSortKey] as number) - (b[rankingSortKey] as number));
    });
    return list;
  }, [rankingsData, rankingSortKey, rankingSortDir]);

  const sortedClubs = useMemo(() => {
    const list = [...clubs];
    list.sort((a, b) => {
      if (clubSort === 'goals_for') return b.avg_scored - a.avg_scored;
      if (clubSort === 'goals_against') return a.avg_conceded - b.avg_conceded;
      if (clubSort === 'played') return b.played - a.played;
      if (clubSort === 'name') return a.name.localeCompare(b.name);
      return b.ppg - a.ppg || b.played - a.played;
    });
    return list;
  }, [clubs, clubSort]);

  useEffect(() => {
    if (!activeTeamId && clubs.length > 0) {
      setActiveTeamId(clubs[0].id);
    }
  }, [clubs, activeTeamId]);

  const { data: profile, isLoading: loadingProfile } = useQuery<TeamProfileResponse>({
    queryKey: ['team-profile', activeTeamId],
    enabled: Boolean(activeTeamId),
    queryFn: async () => {
      const res = await fetch(`/api/v1/clubs/${activeTeamId}/profile?max_recent=15`);
      if (!res.ok) throw new Error('Failed to load team dossier');
      return res.json();
    },
  });

  const { data: weaknessProfile, isLoading: loadingWeakness } = useTeamWeaknessProfile(activeTeamId, 10);

  const { data: allClubsForH2h } = useQuery<{ data: TeamListItem[]; total: number }>({
    queryKey: ['teams-h2h-picker'],
    enabled: clubViewTab === 'H2H',
    queryFn: async () => {
      const res = await fetch('/api/v1/clubs?min_played=1&limit=250');
      if (!res.ok) throw new Error('Failed to load clubs list');
      return res.json();
    },
    staleTime: 300_000,
  });

  useEffect(() => {
    if (clubViewTab === 'H2H' && !h2hOpponentId && clubs.length > 1 && activeTeamId) {
      const other = clubs.find((c) => c.id !== activeTeamId);
      if (other) setH2hOpponentId(other.id);
    }
  }, [clubViewTab, h2hOpponentId, clubs, activeTeamId]);

  const { data: allCompsHistory, isLoading: loadingAllComps } = useQuery<
    TeamAllCompHistoryBlock & { team: { id: number; name: string; logo_url?: string | null; league_code: string; league_name: string } }
  >({
    queryKey: ['team-all-comps', activeTeamId],
    enabled: Boolean(activeTeamId) && clubViewTab === 'ALL_COMPS',
    queryFn: async () => {
      const res = await fetch(`/api/v1/clubs/${activeTeamId}/all-competitions-history`);
      if (!res.ok) throw new Error('Failed to load cross-competition history');
      return res.json();
    },
    staleTime: 300_000,
  });

  const { data: h2hCrossData, isLoading: loadingH2h } = useQuery<CrossCompH2HPayload>({
    queryKey: ['club-vs-club-h2h', activeTeamId, h2hOpponentId],
    enabled: Boolean(activeTeamId && h2hOpponentId && activeTeamId !== h2hOpponentId && clubViewTab === 'H2H'),
    queryFn: async () => {
      const res = await fetch(`/api/v1/clubs/h2h?home_team_id=${activeTeamId}&away_team_id=${h2hOpponentId}`);
      if (!res.ok) throw new Error('Failed to load cross-competition H2H');
      return res.json();
    },
    staleTime: 300_000,
  });

  const handleSelectClub = (id: number) => {
    setActiveTeamId(id);
    navigate(`/teams/${id}`, { replace: true });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <TxCard variant="accent" className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#C2FF38] text-xs font-mono uppercase tracking-wider mb-1">
            <Activity className="w-4 h-4" aria-hidden="true" />
            <span>Team-Wise Game Analysis & Dossier</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Club Intelligence & Match Trends</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Home vs Away goal splits, 1st-half timing, Over/Under frequencies, corners, cards, and full game-by-game history.
          </p>
        </div>
        <TxSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search any club (e.g. Liverpool)..."
          className="w-full md:w-72"
        />
      </TxCard>

      {/* Mode Switcher: Club Dossiers vs Global & Continental Rankings */}
      <div className="border-b border-surface-border pb-3">
        <TxTabBar
          activeTab={pageMode}
          onChange={(tab) => setPageMode(tab)}
          tabs={[
            { id: 'DOSSIERS', label: 'Club Dossiers', icon: Activity },
            { id: 'RANKINGS', label: 'Power Rankings (Europe · Asia · Americas · Africa)', icon: Globe },
          ]}
        />
      </div>

      {pageMode === 'RANKINGS' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {REGION_TABS.map((rt) => {
                const cnt = rankingsData?.region_counts?.[rt.id];
                return (
                  <button
                    key={rt.id}
                    onClick={() => setRankingRegion(rt.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-mono transition-colors border flex items-center gap-1.5 ${
                      rankingRegion === rt.id
                        ? 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/40 font-semibold'
                        : 'bg-[#141417] text-slate-400 border-[#2A2A32] hover:text-white'
                    }`}
                  >
                    <span>{rt.label}</span>
                    {cnt !== undefined && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#0B101C] text-slate-300 border border-[#2A2A32]">
                        {cnt}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <select
                value={rankingSortKey}
                onChange={(e) => {
                  const k = e.target.value as typeof rankingSortKey;
                  setRankingSortKey(k);
                  setRankingSortDir(k === 'team_name' || k === 'league_name' || k === 'rank' ? 'asc' : 'desc');
                }}
                aria-label="Sort power rankings"
                className="bg-[#0B101C] border border-[#2A2A32] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-[#C2FF38] cursor-pointer"
              >
                <option value="power_score">Sort: Power Score</option>
                <option value="elo">Sort: Elo Rating</option>
                <option value="ppg">Sort: PPG</option>
                <option value="gd_per_game">Sort: GD / Game</option>
                <option value="played">Sort: Matches Played</option>
                <option value="won">Sort: Wins</option>
                <option value="win_pct">Sort: Win %</option>
                <option value="team_name">Sort: Club (A-Z)</option>
                <option value="league_name">Sort: League (A-Z)</option>
              </select>
              <button
                type="button"
                onClick={() => setRankingSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                className="px-2.5 py-1.5 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-[11px] font-mono text-slate-300 hover:text-[#C2FF38] hover:border-[#C2FF38]/40 transition-colors"
                title="Toggle sort direction"
              >
                {rankingSortDir === 'desc' ? '↓ Desc' : '↑ Asc'}
              </button>
              <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-[#C2FF38]" />
                <span>Split-Year (2026/27) &amp; Yearly (2026)</span>
              </div>
            </div>
          </div>

          {/* Normalization Methodology Card */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#10141f] border border-[#232b3d] rounded-xl p-3.5 text-xs">
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase text-amber-300 font-bold">1. Gap-Aware Season Isolation</div>
              <p className="text-slate-400 leading-relaxed">
                Detects &ge;35-day off-season gaps plus league calendars so <strong className="text-slate-200">Split-Year (Aug–May)</strong> and <strong className="text-slate-200">Yearly (Jan–Dec)</strong> clubs only count active-season games.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase text-cyan-300 font-bold">2. Rate &amp; Sample Normalization</div>
              <p className="text-slate-400 leading-relaxed">
                Scores <strong className="text-slate-200">PPG</strong> and <strong className="text-slate-200">GD/Game</strong> with 8-match Bayesian shrinkage so 30-game yearly clubs and 14-game European clubs compare fairly.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase text-[#C2FF38] font-bold">3. Cross-Play Elo Calibration</div>
              <p className="text-slate-400 leading-relaxed">
                Time-decay Elo seeded by league tier and calibrated across <strong className="text-slate-200">UCL / UEL / ACL</strong> cross-region matches (<strong className="text-slate-200">50% Elo + 32% PPG + 18% GD/G</strong>).
              </p>
            </div>
          </div>

          <div className="bg-[#141417] border border-[#2A2A32] rounded-xl overflow-hidden">
            {loadingRankings ? (
              <div className="p-10 flex justify-center">
                <LoadingSpinner label="Computing cross-league power rankings..." />
              </div>
            ) : !rankingsData?.rankings?.length ? (
              <div className="p-8 text-center text-xs text-slate-400">No ranked clubs match the current filter.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#2A2A32] bg-[#0f131d] text-[10px] font-mono uppercase text-slate-400 select-none">
                      <th onClick={() => handleRankingSort('rank')} className="py-2.5 px-3 cursor-pointer hover:text-[#C2FF38]">
                        # {rankingSortKey === 'rank' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th className="py-2.5 px-3">Global</th>
                      <th onClick={() => handleRankingSort('team_name')} className="py-2.5 px-3 cursor-pointer hover:text-[#C2FF38]">
                        Club {rankingSortKey === 'team_name' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('league_name')} className="py-2.5 px-3 cursor-pointer hover:text-[#C2FF38]">
                        League {rankingSortKey === 'league_name' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th className="py-2.5 px-3">Season</th>
                      <th onClick={() => handleRankingSort('played')} className="py-2.5 px-3 text-right cursor-pointer hover:text-[#C2FF38]">
                        P {rankingSortKey === 'played' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('won')} className="py-2.5 px-2.5 text-right cursor-pointer text-emerald-600 dark:text-emerald-400 hover:text-[#C2FF38]">
                        W {rankingSortKey === 'won' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('drawn')} className="py-2.5 px-2.5 text-right cursor-pointer text-amber-600 dark:text-amber-300 hover:text-[#C2FF38]">
                        D {rankingSortKey === 'drawn' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('lost')} className="py-2.5 px-2.5 text-right cursor-pointer text-rose-600 dark:text-rose-400 hover:text-[#C2FF38]">
                        L {rankingSortKey === 'lost' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('gd_per_game')} className="py-2.5 px-3 text-right cursor-pointer hover:text-[#C2FF38]">
                        GD/G {rankingSortKey === 'gd_per_game' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('ppg')} className="py-2.5 px-3 text-right cursor-pointer hover:text-[#C2FF38]">
                        PPG {rankingSortKey === 'ppg' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('elo')} className="py-2.5 px-3 text-right cursor-pointer hover:text-[#C2FF38]">
                        Elo {rankingSortKey === 'elo' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th onClick={() => handleRankingSort('power_score')} className="py-2.5 px-3 text-right cursor-pointer hover:text-[#C2FF38]">
                        Power {rankingSortKey === 'power_score' ? (rankingSortDir === 'asc' ? '↑' : '↓') : ''}
                      </th>
                      <th className="py-2.5 px-3 text-right">Form</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2A2A32]/60">
                    {sortedRankings.map((row) => (
                      <tr
                        key={row.team_id}
                        onClick={() => {
                          setPageMode('DOSSIERS');
                          handleSelectClub(row.team_id);
                        }}
                        className="hover:bg-[#1a1f2c] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-[#C2FF38]">{row.rank}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">#{row.global_rank}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <TeamLogo teamName={row.team_name} logoUrl={row.logo} size="xs" />
                            <span className="font-semibold text-white">{row.team_name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5 text-slate-300">
                            <LeagueLogo league={row.league_code} size="xs" />
                            <span className="font-mono text-[11px]">{row.league_name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                              row.season_type.startsWith('Yearly')
                                ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                                : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            }`}
                          >
                            {row.season_type}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-300">{row.played}</td>
                        <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {row.won}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-300">
                          {row.drawn}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                          {row.lost}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono ${
                            row.gd_per_game >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {row.gd_per_game >= 0 ? `+${row.gd_per_game.toFixed(2)}` : row.gd_per_game.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-white">
                          {row.ppg.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-300">{row.elo.toFixed(0)}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#C2FF38]">
                          {row.power_score.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          <div className="inline-flex items-center justify-end gap-0.5">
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {pageMode === 'DOSSIERS' && (
        <>
      {/* League Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {LEAGUE_TABS.map((tab) => (
          <button
            key={tab.code}
            onClick={() => {
              setSelectedLeague(tab.code);
              setActiveTeamId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-colors border ${
              selectedLeague === tab.code
                ? 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/40 font-semibold'
                : 'bg-[#141417] text-slate-400 border-[#2A2A32] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Club Selector List */}
        <div className="lg:col-span-4 bg-[#141417] border border-[#2A2A32] rounded-xl overflow-hidden flex flex-col max-h-[760px]">
          <div className="px-4 py-2.5 border-b border-[#2A2A32] flex items-center justify-between gap-2 text-xs font-mono text-[#9ca3af]">
            <span>Clubs ({sortedClubs.length})</span>
            <select
              value={clubSort}
              onChange={(e) => setClubSort(e.target.value as typeof clubSort)}
              aria-label="Sort clubs"
              className="bg-[#0B101C] border border-[#2A2A32] rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-[#C2FF38] cursor-pointer"
            >
              <option value="ppg">Sort: PPG</option>
              <option value="goals_for">Sort: Goals For</option>
              <option value="goals_against">Sort: Best Defense</option>
              <option value="played">Sort: Matches</option>
              <option value="name">Sort: Name (A-Z)</option>
            </select>
          </div>
          <div className="overflow-y-auto divide-y divide-[#2A2A32]/60 flex-1">
            {loadingList ? (
              <div className="p-8 flex justify-center">
                <LoadingSpinner />
              </div>
            ) : sortedClubs.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">No matching clubs found.</div>
            ) : (
              sortedClubs.map((c) => {
                const isSelected = c.id === activeTeamId;
                return (
                  <button
                    key={c.id}
                    onClick={() => handleSelectClub(c.id)}
                    className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors ${
                      isSelected ? 'bg-[#1e2536] border-l-2 border-l-[#C2FF38]' : 'hover:bg-[#1a1f2c]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamLogo teamName={c.name} logoUrl={c.logo_url} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{c.name}</div>
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                          <span>{c.league_code}</span>
                          <span>•</span>
                          <span>{c.played}P</span>
                          <span className="flex gap-0.5 ml-1">
                            {c.form.slice(0, 5).map((f, i) => (
                              <span
                                key={i}
                                className={`px-1 rounded text-[9px] font-bold ${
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
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0 ml-2">
                      <div className="text-xs font-bold text-[#C2FF38]">{c.ppg.toFixed(2)}</div>
                      <div className="text-[10px] text-slate-400">
                        {c.avg_scored}/{c.avg_conceded}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Full Team Dossier Detail */}
        <div className="lg:col-span-8 space-y-5">
          {/* Sub-view Switcher: Dossier vs All Competitions vs Head-to-Head */}
          <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-1.5 flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setClubViewTab('DOSSIER')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all ${
                clubViewTab === 'DOSSIER'
                  ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Tactical Dossier &amp; Splits</span>
            </button>
            <button
              onClick={() => setClubViewTab('ANALYZER')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all ${
                clubViewTab === 'ANALYZER'
                  ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Team Analyzer &amp; Weaknesses</span>
            </button>
            <button
              onClick={() => setClubViewTab('ALL_COMPS')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all ${
                clubViewTab === 'ALL_COMPS'
                  ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>All Competitions (Leagues &amp; Cups)</span>
            </button>
            <button
              onClick={() => setClubViewTab('H2H')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all ${
                clubViewTab === 'H2H'
                  ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Head-to-Head (H2H)</span>
            </button>
          </div>

          {clubViewTab === 'ANALYZER' ? (
            <TeamWeaknessCard profile={weaknessProfile} dossierProfile={profile} isLoading={loadingWeakness && loadingProfile} />
          ) : clubViewTab === 'ALL_COMPS' ? (
            loadingAllComps || !allCompsHistory ? (
              <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-8 flex justify-center">
                <LoadingSpinner label="Loading club match history across leagues, cups & Europe..." />
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
                    <div className="flex items-center gap-3">
                      <TeamLogo teamName={allCompsHistory.team.name} logoUrl={allCompsHistory.team.logo_url} size="lg" />
                      <div>
                        <h3 className="text-base font-bold text-white">{allCompsHistory.team.name} — All Competitions</h3>
                        <p className="text-xs font-mono text-slate-400">
                          {allCompsHistory.summary.played} Played • {allCompsHistory.summary.wins}W-{allCompsHistory.summary.draws}D-{allCompsHistory.summary.losses}L • {allCompsHistory.summary.gf}:{allCompsHistory.summary.ga} • BTTS {allCompsHistory.summary.btts_pct}% • O2.5 {allCompsHistory.summary.over_25_pct}%
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['ALL', 'LEAGUE', 'CONTINENTAL', 'CUP'] as const).map((grp) => (
                        <button
                          key={grp}
                          onClick={() => setCompGroupFilter(grp)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border ${
                            compGroupFilter === grp
                              ? 'bg-[#C2FF38] text-[#0B101C] border-[#C2FF38] font-bold'
                              : 'bg-[#0b0e14] text-slate-300 border-[#232b3d]'
                          }`}
                        >
                          {grp === 'ALL' ? 'All' : grp === 'LEAGUE' ? 'League' : grp === 'CONTINENTAL' ? 'UCL / Europe' : 'Cups'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Per-competition split cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {allCompsHistory.competitions
                      .filter((c) => compGroupFilter === 'ALL' || c.group === compGroupFilter)
                      .map((c) => (
                        <div key={c.name} className="p-3 rounded-xl bg-[#0f131d] border border-[#2A2A32] space-y-1">
                          <div className="text-xs font-bold text-white truncate">{c.name}</div>
                          <div className="text-xs font-mono text-[#C2FF38] font-bold">
                            {c.wins}W-{c.draws}D-{c.losses}L ({c.ppg} PPG)
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {c.played}P • {c.gf}:{c.ga} • BTTS {c.btts_pct}% • O2.5 {c.over_25_pct}%
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* All-Competitions Match History Table */}
                <div className="bg-[#141417] border border-[#2A2A32] rounded-xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-[#2A2A32] flex items-center justify-between text-xs font-mono text-slate-300">
                    <span>Cross-Competition Match Log</span>
                    <span className="text-slate-400">
                      {allCompsHistory.matches.filter((m) => compGroupFilter === 'ALL' || m.competition_group === compGroupFilter).length} matches
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                    <table className="w-full text-xs font-mono">
                      <thead className="bg-[#121620] text-slate-400 text-[10px] uppercase sticky top-0">
                        <tr>
                          <th className="py-2.5 px-4 text-left">Date</th>
                          <th className="py-2.5 px-3 text-left">Competition</th>
                          <th className="py-2.5 px-3 text-left">Res</th>
                          <th className="py-2.5 px-3 text-left">Venue</th>
                          <th className="py-2.5 px-3 text-left">Opponent</th>
                          <th className="py-2.5 px-4 text-right">Score</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1e2434]">
                        {allCompsHistory.matches
                          .filter((m) => compGroupFilter === 'ALL' || m.competition_group === compGroupFilter)
                          .map((m, idx) => (
                            <tr
                              key={`${m.date}-${idx}`}
                              onClick={() => m.match_id && navigate(`/matches/${m.match_id}`)}
                              className={m.match_id ? 'hover:bg-[#1a1f2c] cursor-pointer' : ''}
                            >
                              <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">{m.date ? m.date.slice(0, 10) : '—'}</td>
                              <td className="py-2.5 px-3 text-cyan-300">{m.competition}</td>
                              <td className="py-2.5 px-3">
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
                              </td>
                              <td className="py-2.5 px-3 text-slate-400">{m.venue === 'HOME' ? 'H' : 'A'}</td>
                              <td className="py-2.5 px-3 text-white font-sans font-medium">{m.opponent_name}</td>
                              <td className="py-2.5 px-4 text-right font-bold text-white">{m.score}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )
          ) : clubViewTab === 'H2H' ? (
            <div className="space-y-4">
              <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-mono text-slate-300">
                  Compare <strong className="text-[#C2FF38]">{profile?.team.name || 'Selected Club'}</strong> vs Opponent (All Leagues &amp; Cups):
                </div>
                <select
                  aria-label="H2H Opponent Selector"
                  value={h2hOpponentId ?? ''}
                  onChange={(e) => setH2hOpponentId(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-lg bg-[#0b0e14] border border-[#232b3d] text-white text-xs font-sans min-w-[220px]"
                >
                  {(allClubsForH2h?.data || clubs)
                    .filter((c) => c.id !== activeTeamId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.league_code})
                      </option>
                    ))}
                </select>
              </div>
              {loadingH2h || !h2hCrossData ? (
                <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-8 flex justify-center">
                  <LoadingSpinner label="Loading cross-competition Head-to-Head clashes..." />
                </div>
              ) : (
                <CrossCompHistoryAndH2H data={h2hCrossData} />
              )}
            </div>
          ) : loadingProfile || !profile ? (
            <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-12 flex justify-center">
              <LoadingSpinner label="Loading club tactical dossier..." />
            </div>
          ) : (
            <>
              {/* Tactical Weakness & Current-Scenario Profile */}
              <TeamWeaknessCard profile={weaknessProfile} dossierProfile={profile} isLoading={loadingWeakness && loadingProfile} />

              {/* Team Summary Card */}
              <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#2A2A32]">
                  <div className="flex items-center gap-3">
                    <TeamLogo teamName={profile.team.name} logoUrl={profile.team.logo_url} size="lg" />
                    <div>
                      <h2 className="text-lg font-bold text-white">{profile.team.name}</h2>
                      <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
                        <LeagueLogo league={profile.team.league_code} size="xs" />
                        <span>{profile.team.league_name}</span>
                        <span>•</span>
                        <span>
                          {profile.summary.wins}W-{profile.summary.draws}D-{profile.summary.losses}L ({profile.summary.points} pts)
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono">
                    {profile.summary.form.map((f, idx) => (
                      <span
                        key={idx}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold border ${
                          f === 'W'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                            : f === 'D'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                            : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/40'
                        }`}
                      >
                        {f}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Home vs Away Splits */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
                  <div className="bg-[#0f131d] border border-[#2A2A32] rounded-lg p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Home Scoring</div>
                    <div className="text-base font-bold text-white font-mono mt-1">
                      {profile.splits.home.avg_scored} <span className="text-xs text-slate-400">/ {profile.splits.home.avg_conceded} con</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {profile.splits.home.played} {profile.splits.home.played === 1 ? 'match' : 'matches'}
                    </div>
                  </div>
                  <div className="bg-[#0f131d] border border-[#2A2A32] rounded-lg p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Away Scoring</div>
                    <div className="text-base font-bold text-white font-mono mt-1">
                      {profile.splits.away.avg_scored} <span className="text-xs text-slate-400">/ {profile.splits.away.avg_conceded} con</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {profile.splits.away.played} {profile.splits.away.played === 1 ? 'match' : 'matches'}
                    </div>
                  </div>
                  <div className="bg-[#0f131d] border border-[#2A2A32] rounded-lg p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Avg Corners</div>
                    <div className="text-base font-bold text-[#C2FF38] font-mono mt-1">
                      {profile.situational_stats.avg_corners_for ?? '—'}{' '}
                      <span className="text-xs text-slate-400">/ {profile.situational_stats.avg_corners_against ?? '—'} ag</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      SoT: {profile.situational_stats.avg_shots_on_target ?? '—'} • Poss: {profile.situational_stats.avg_possession ? `${profile.situational_stats.avg_possession}%` : '—'}
                    </div>
                  </div>
                  <div className="bg-[#0f131d] border border-[#2A2A32] rounded-lg p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Discipline</div>
                    <div className="text-base font-bold text-amber-300 font-mono mt-1">
                      {profile.situational_stats.avg_yellow_cards ?? '—'} <span className="text-xs text-slate-400">YC/game</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      Fouls: {profile.situational_stats.avg_fouls ?? '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Game Patterns & Market Tendency Rates */}
              <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-5">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300 mb-3">
                  <TrendingUp className="w-4 h-4 text-[#C2FF38]" />
                  <span>Most Frequent Team Game Patterns</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 font-mono">
                  {[
                    { label: 'Over 1.5 Goals', val: `${profile.probabilities_and_trends.over_1_5_pct}%` },
                    { label: 'Over 2.5 Goals', val: `${profile.probabilities_and_trends.over_2_5_pct}%` },
                    { label: 'BTTS (Yes)', val: `${profile.probabilities_and_trends.btts_pct}%` },
                    { label: 'Clean Sheet', val: `${profile.probabilities_and_trends.clean_sheet_pct}%` },
                    { label: '1st Half Goal', val: profile.probabilities_and_trends.first_half_goal_pct != null ? `${profile.probabilities_and_trends.first_half_goal_pct}%` : '—' },
                  ].map((item, i) => (
                    <div key={i} className="bg-[#0f131d] border border-[#2A2A32] rounded-lg p-2.5 text-center">
                      <div className="text-[10px] text-slate-400">{item.label}</div>
                      <div className="text-sm font-bold text-[#C2FF38] mt-0.5">{item.val}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Game-by-Game Match History Log */}
              <div className="bg-[#141417] border border-[#2A2A32] rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-[#2A2A32] flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300">
                    <Flag className="w-4 h-4 text-[#C2FF38]" />
                    <span>Game-by-Game Boxscore History</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Last {profile.recent_matches.length} finished matches
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead className="bg-[#121620] text-slate-400 text-[10px] uppercase">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Res</th>
                        <th className="py-2.5 px-3 text-left">Venue</th>
                        <th className="py-2.5 px-3 text-left">Opponent</th>
                        <th className="py-2.5 px-3 text-center">Score</th>
                        <th className="py-2.5 px-3 text-center">Corners</th>
                        <th className="py-2.5 px-3 text-center">Shots (SoT)</th>
                        <th className="py-2.5 px-3 text-center">Poss</th>
                        <th className="py-2.5 px-3 text-center">Cards</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e2434]">
                      {profile.recent_matches.map((rm) => (
                        <tr
                          key={rm.match_id}
                          onClick={() => navigate(`/matches/${rm.match_id}`)}
                          className="hover:bg-[#1a1f2c] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-4">
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                rm.result === 'W'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : rm.result === 'D'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {rm.result}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">{rm.venue === 'HOME' ? 'H' : 'A'}</td>
                          <td className="py-2.5 px-3 text-white font-sans font-medium">{rm.opponent_name}</td>
                          <td className="py-2.5 px-3 text-center font-bold text-white">
                            {rm.team_goals}-{rm.opponent_goals}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-300">
                            {rm.corners_for != null ? `${rm.corners_for}-${rm.corners_against ?? '?'}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-300">
                            {rm.shots_total != null ? `${rm.shots_total} (${rm.shots_on_target ?? 0})` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-300">
                            {rm.possession != null ? `${rm.possession}%` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-center text-amber-300">
                            {rm.yellow_cards != null ? rm.yellow_cards : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Upcoming Schedule */}
              {profile.upcoming_matches.length > 0 && (
                <div className="bg-[#141417] border border-[#2A2A32] rounded-xl p-5">
                  <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-300 mb-3">
                    <Calendar className="w-4 h-4 text-[#C2FF38]" />
                    <span>Upcoming Schedule</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {profile.upcoming_matches.map((um) => (
                      <div
                        key={um.match_id}
                        onClick={() => navigate(`/matches/${um.match_id}`)}
                        className="bg-[#0f131d] border border-[#2A2A32] hover:border-[#C2FF38]/40 rounded-lg p-3 flex items-center justify-between cursor-pointer transition-colors"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {um.venue === 'HOME' ? 'vs' : '@'} {um.opponent_name}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {um.league_code} • {um.kickoff_at ? formatDateTime(um.kickoff_at).full : 'TBD'}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/20">
                          Analyze →
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
};
