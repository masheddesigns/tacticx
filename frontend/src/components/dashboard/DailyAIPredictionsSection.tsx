import React, { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Sparkles,
  Trophy,
  Flame,
  ShieldCheck,
  TrendingUp,
  Target,
  Layers,
  ChevronRight,
  Share2,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  Activity,
  ArrowUpDown,
  Filter,
  Zap,
  Info,
  Award,
  Copy,
  Check,
  History,
  BarChart3,
  RotateCcw,
  Ticket,
  Wallet,
  Bell,
  BellOff,
  Trash2,
  Plus,
} from 'lucide-react';
import {
  DailyRankedPrediction,
  DailyPredictionSlip,
  RankedPredictionOutcome,
  HistoricalSlipItem,
} from '../../api/types';
import { usePredictionHistory } from '../../api/queries';
import { formatDayDisplay, formatDateTime, getTodayString, getDayOffsetString, getSavedTimeZone, getTimeZoneShortLabel } from '../../lib/utils';
import { ShareSlipModal } from './ShareSlipModal';
import { TeamLogo } from '../common/TeamLogo';
import { LeagueLogo } from '../common/LeagueLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';

export interface DailyAIPredictionsSectionProps {
  rankedPredictions?: DailyRankedPrediction[];
  slips?: DailyPredictionSlip[];
  dateStr: string;
  timeZone: 'IST' | 'UTC' | 'local' | string;
  isLoading?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  onDateChange?: (date: string) => void;
}

export type RankingFilterMode = 'ALL' | 'BANKERS' | 'VALUE' | 'GOALS' | 'SAFETY';
export type RankingSortMode = 'RANK' | 'PROB_DESC' | 'ODDS_DESC' | 'EV_DESC';
export type ViewTabMode = 'RANKED_MATCHES' | 'SHARP_EV' | 'LIVE_INPLAY' | 'COMBO_SLIPS' | 'PREDICTION_HISTORY' | 'MY_LEDGER';

interface SharpEVPick {
  match_id: number;
  fixture: string;
  home_team: string;
  away_team: string;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  league_code: string;
  league_name: string;
  kickoff_at: string;
  pick: string;
  market: string;
  model_probability: number;
  market_implied_prob: number;
  devigged_implied_prob?: number;
  overround_pct?: number;
  is_derived_quote?: boolean;
  bookmaker_odds: number;
  fair_odds: number;
  ev_pct: number;
  ev_edge: string | number;
  recommended_units: number;
  recommended_stake: string;
  rest_days?: {
    home?: { rest_days?: number; fatigue_factor?: number; congested?: boolean };
    away?: { rest_days?: number; fatigue_factor?: number; congested?: boolean };
  };
  lineup_notes?: string[];
  top_scorelines?: Array<{ score: string; probability: number }>;
  correlated_builders?: Array<{ label: string; probability: number }>;
}

interface SharpEVResponse {
  matches_scanned: number;
  min_ev_threshold_pct: number;
  total_sharp_picks: number;
  leagues?: Array<{ code: string; name: string }>;
  markets?: string[];
  picks: SharpEVPick[];
}

interface LiveOutcomeOption {
  pick: string;
  market: string;
  probability: number;
  fair_odds: number;
  confidence: string;
  form_h2h_score: number;
  backing_reason: string;
}

interface LiveOpportunity {
  match_id: number;
  fixture: string;
  home_team: string;
  away_team: string;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  league_code: string;
  league_name: string;
  status: string;
  minute: number | string;
  score: string;
  home_score: number;
  away_score: number;
  live_stats: {
    shots?: string;
    shots_on_target?: string;
    corners?: string;
    red_cards?: string;
    possession?: string;
  };
  remaining_home_xg?: number;
  remaining_away_xg?: number;
  remaining_expected_goals: number;
  next_goal_probability: number;
  two_more_goals_prob: number;
  recommended_live_pick: string;
  recommended_market?: string;
  recommended_probability: number;
  recommended_odds?: number;
  recommended_reason?: string;
  form_h2h_alignment_score?: number;
  top_live_outcomes?: LiveOutcomeOption[];
  live_win_probs?: {
    home_win: number;
    draw: number;
    away_win: number;
    double_chance_1x: number;
    double_chance_x2: number;
    btts_yes: number;
    over_next_line: number;
    next_line: number;
    home_scores_again: number;
    away_scores_again: number;
  };
  form_edge?: {
    home_form: string[];
    away_form: string[];
    home_ppg: number;
    away_ppg: number;
    home_win_rate: number;
    away_win_rate: number;
    home_btts_pct: number;
    away_btts_pct: number;
    home_over_25_pct: number;
    away_over_25_pct: number;
    home_played: number;
    away_played: number;
    form_advantage_team: string;
    summary_text: string;
  };
  h2h_insight?: {
    total_meetings: number;
    home_wins: number;
    draws: number;
    away_wins: number;
    avg_total_goals: number;
    btts_pct: number;
    over_15_pct: number;
    over_25_pct: number;
    dominance_side: string;
    summary_text: string;
    recent_meetings: Array<{
      date: string;
      competition: string;
      home_team: string;
      away_team: string;
      home_score?: number;
      away_score?: number;
    }>;
  };
  alert_level?: 'HIGH' | 'NORMAL';
  signals: string[];
}

interface LiveSlipItem extends DailyPredictionSlip {
  picks: Array<
    DailyPredictionSlip['picks'][number] & {
      is_live?: boolean;
      live_score?: string;
      live_minute?: number | string;
      reason?: string;
    }
  >;
}

interface LiveOpportunitiesResponse {
  live_count: number;
  opportunities: LiveOpportunity[];
  live_slips?: LiveSlipItem[];
  scanner_meta?: {
    engine: string;
    h2h_integrated: boolean;
    form_integrated: boolean;
  };
}

interface UserBetItem {
  id: number;
  match_id?: number | null;
  fixture: string;
  home_team: string;
  away_team: string;
  league_code: string;
  league_name: string;
  kickoff_at?: string | null;
  source_tab: string;
  market: string;
  pick: string;
  model_probability: number;
  odds_taken: number;
  closing_odds?: number | null;
  clv_pct?: number | null;
  stake_units: number;
  status: 'PENDING' | 'WON' | 'LOST' | 'VOID';
  unit_pnl: number;
  notes?: string;
  created_at?: string | null;
}

interface BetLedgerResponse {
  starting_bankroll: number;
  current_bankroll: number;
  net_units: number;
  roi_pct: number;
  total_bets: number;
  won: number;
  lost: number;
  void: number;
  pending: number;
  win_rate_pct: number;
  avg_clv_pct?: number | null;
  clv_sample_count: number;
  today_exposure_units: number;
  daily_exposure_cap: number;
  exposure_warning: boolean;
  bets: UserBetItem[];
}

interface LeagueCalibrationRow {
  league_code: string;
  league_name: string;
  matches: number;
  won: number;
  win_rate_pct: number;
  avg_brier_score: number;
  net_units: number;
  roi_pct: number;
}

interface LeagueCalibrationResponse {
  days: number;
  total_evaluated: number;
  leagues: LeagueCalibrationRow[];
}

export const DailyAIPredictionsSection: React.FC<DailyAIPredictionsSectionProps> = ({
  rankedPredictions = [],
  slips = [],
  dateStr,
  timeZone = getSavedTimeZone(),
  isLoading = false,
  error = null,
  onRetry,
  onDateChange,
}) => {
  const [activeTab, setActiveTab] = useState<ViewTabMode>('RANKED_MATCHES');
  const [filterMode, setFilterMode] = useState<RankingFilterMode>('ALL');
  const [selectedLeague, setSelectedLeague] = useState<string>('ALL');
  const [sortMode, setSortMode] = useState<RankingSortMode>('RANK');
  const [selectedSlipForShare, setSelectedSlipForShare] = useState<DailyPredictionSlip | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copiedSlipId, setCopiedSlipId] = useState<string | null>(null);

  const todayStr = useMemo(() => getTodayString(timeZone), [timeZone]);
  const yesterdayStr = useMemo(() => getDayOffsetString(-1, timeZone), [timeZone]);
  const tomorrowStr = useMemo(() => getDayOffsetString(1, timeZone), [timeZone]);
  const isPastDate = Boolean(dateStr && dateStr < todayStr);

  // Date-wise tabs matching the top-of-screen DateSliderTabs
  const dateWiseTabs = useMemo(() => {
    const list: Array<{
      dateStr: string;
      relativeLabel: string;
      dayMonthLabel: string;
      isPast: boolean;
      isToday: boolean;
    }> = [];
    for (let offset = -5; offset <= 5; offset++) {
      const dStr = getDayOffsetString(offset, timeZone);
      const isToday = dStr === todayStr;
      const isYesterday = dStr === yesterdayStr;
      const isTomorrow = dStr === tomorrowStr;
      const parts = dStr.split('-').map(Number);
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
      const dayNum = d.getUTCDate();
      const monthShort = d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase();
      const weekdayShort = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
      let relativeLabel = weekdayShort;
      if (isToday) relativeLabel = 'TODAY';
      else if (isYesterday) relativeLabel = 'YESTERDAY';
      else if (isTomorrow) relativeLabel = 'TOMORROW';

      list.push({
        dateStr: dStr,
        relativeLabel,
        dayMonthLabel: `${dayNum} ${monthShort}`,
        isPast: dStr < todayStr,
        isToday,
      });
    }
    return list;
  }, [timeZone, todayStr, yesterdayStr, tomorrowStr]);

  // Historical Track Record date-wise states (synced with top date bar)
  const [historyDate, setHistoryDate] = useState<string>(dateStr <= todayStr ? dateStr : yesterdayStr);
  const [historyLeague, setHistoryLeague] = useState<string>('ALL');
  const [historyOutcome, setHistoryOutcome] = useState<'ALL' | 'WON' | 'LOST'>('ALL');
  const [historySubTab, setHistorySubTab] = useState<'SLIPS' | 'MATCHES'>('MATCHES');

  // Sync historyDate when top-of-screen dateStr changes to a past or current date
  useEffect(() => {
    if (dateStr && dateStr <= todayStr) {
      setHistoryDate(dateStr);
    }
  }, [dateStr, todayStr]);

  const { data: historyData, isLoading: isHistoryLoading, refetch: refetchHistory } = usePredictionHistory({
    date: historyDate !== 'ALL' ? historyDate : undefined,
    days: 30,
    league: historyLeague !== 'ALL' ? historyLeague : undefined,
    outcome: historyOutcome,
    limit: 100,
    tz: timeZone,
  });

  const [minEvFilter, setMinEvFilter] = useState<number>(2.0);
  const [sharpLeague, setSharpLeague] = useState<string>('ALL');
  const [sharpMarket, setSharpMarket] = useState<string>('ALL');
  const [sharpBestPerMatch, setSharpBestPerMatch] = useState<boolean>(false);
  const [sharpSortBy, setSharpSortBy] = useState<'ev_pct' | 'prob_desc' | 'kelly_desc'>('ev_pct');
  const [selectedSharpKeys, setSelectedSharpKeys] = useState<string[]>([]);
  const [liveAlertsEnabled, setLiveAlertsEnabled] = useState<boolean>(false);
  const [ledgerFilterStatus, setLedgerFilterStatus] = useState<'ALL' | 'PENDING' | 'WON' | 'LOST'>('ALL');
  const [ledgerToast, setLedgerToast] = useState<string | null>(null);
  const [seenHighAlerts, setSeenHighAlerts] = useState<Set<number>>(new Set());

  const {
    data: sharpData,
    isLoading: isSharpLoading,
    refetch: refetchSharp,
  } = useQuery<SharpEVResponse>({
    queryKey: ['sharp-ev', minEvFilter, sharpLeague, sharpMarket, sharpBestPerMatch, sharpSortBy],
    queryFn: async () => {
      const qs = new URLSearchParams({
        min_ev_pct: String(minEvFilter),
        best_per_match: String(sharpBestPerMatch),
        sort_by: sharpSortBy,
      });
      if (sharpLeague !== 'ALL') qs.set('league', sharpLeague);
      if (sharpMarket !== 'ALL') qs.set('market', sharpMarket);
      const res = await fetch(`/api/v1/matches/sharp-ev?${qs.toString()}`);
      if (!res.ok) throw new Error('Failed to load Sharp +EV board');
      return res.json();
    },
    staleTime: 60_000,
  });

  const {
    data: liveData,
    isLoading: isLiveLoading,
    refetch: refetchLive,
  } = useQuery<LiveOpportunitiesResponse>({
    queryKey: ['live-opportunities'],
    queryFn: async () => {
      const res = await fetch('/api/v1/matches/live-opportunities');
      if (!res.ok) throw new Error('Failed to load live opportunities');
      return res.json();
    },
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const { data: leagueCalibrationData, isLoading: isCalibrationLoading } = useQuery<LeagueCalibrationResponse>({
    queryKey: ['league-calibration'],
    enabled: activeTab === 'PREDICTION_HISTORY',
    queryFn: async () => {
      const res = await fetch('/api/v1/matches/league-calibration?days=30');
      if (!res.ok) throw new Error('Failed to load league calibration');
      return res.json();
    },
    staleTime: 120_000,
  });

  const {
    data: ledgerData,
    isLoading: isLedgerLoading,
    refetch: refetchLedger,
  } = useQuery<BetLedgerResponse>({
    queryKey: ['user-bets-ledger'],
    queryFn: async () => {
      const res = await fetch('/api/v1/bets');
      if (!res.ok) throw new Error('Failed to load Personal Bet Ledger');
      return res.json();
    },
    staleTime: 30_000,
  });

  // Live alert notification chime + banner when enabled
  useEffect(() => {
    if (!liveAlertsEnabled || !liveData?.opportunities?.length) return;
    const highAlerts = liveData.opportunities.filter(
      (o) => o.alert_level === 'HIGH' && !seenHighAlerts.has(o.match_id)
    );
    if (highAlerts.length === 0) return;
    setSeenHighAlerts((prev) => {
      const next = new Set(prev);
      highAlerts.forEach((h) => next.add(h.match_id));
      return next;
    });
    const top = highAlerts[0];
    setLedgerToast(`Live Alert: ${top.fixture} (${top.score}, ${top.minute}') • ${top.recommended_live_pick} (${top.recommended_probability.toFixed(0)}%)`);
    setTimeout(() => setLedgerToast(null), 6000);
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.value = 0.06;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.14);
      }
    } catch {
      // Audio autoplay blocked cleanly ignored
    }
  }, [liveAlertsEnabled, liveData, seenHighAlerts]);

  const showToast = (msg: string) => {
    setLedgerToast(msg);
    setTimeout(() => setLedgerToast(null), 4000);
  };

  const handleLogBet = async (payload: {
    match_id?: number | null;
    fixture: string;
    home_team?: string;
    away_team?: string;
    league_code?: string;
    league_name?: string;
    kickoff_at?: string | null;
    source_tab: string;
    market: string;
    pick: string;
    model_probability: number;
    odds_taken: number;
    stake_units: number;
    notes?: string;
  }) => {
    try {
      const res = await fetch('/api/v1/bets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to log bet');
      const data = await res.json();
      await refetchLedger();
      const warn = data.exposure_warning
        ? ` (Daily exposure ${data.today_exposure_units}u exceeds ${data.daily_exposure_cap}u cap!)`
        : ` (Today exposure: ${data.today_exposure_units}u / ${data.daily_exposure_cap}u)`;
      showToast(`Logged ${payload.pick} @ ${payload.odds_taken.toFixed(2)} (${payload.stake_units}u)${warn}`);
    } catch {
      showToast('Could not log bet to ledger');
    }
  };

  const handleSettleAndRefreshClv = async () => {
    try {
      const res = await fetch('/api/v1/bets/settle', { method: 'POST' });
      const data = await res.json();
      await refetchLedger();
      showToast(`Settled ${data.settled ?? 0} bets & updated ${data.clv_updated ?? 0} CLV lines.`);
    } catch {
      showToast('Failed to settle bets');
    }
  };

  const handleSyncPrekickoff = async () => {
    try {
      const res = await fetch('/api/v1/bets/sync-prekickoff', { method: 'POST' });
      const data = await res.json();
      await Promise.all([refetchSharp(), refetchLedger()]);
      showToast(`Pre-kickoff sync: ${data.synced_matches ?? 0} games, +${data.lineups_added ?? 0} starters, +${data.odds_updated ?? 0} odds.`);
    } catch {
      showToast('Pre-kickoff sync failed');
    }
  };

  const handleDeleteBet = async (betId: number) => {
    try {
      const res = await fetch(`/api/v1/bets/${betId}`, { method: 'DELETE' });
      if (res.ok) {
        await refetchLedger();
        showToast('Removed bet from ledger.');
      }
    } catch {
      showToast('Delete failed');
    }
  };

  // Effective Historical Slips (uses backend payload with robust client derivation fallback)
  const effectiveHistoricalSlips = useMemo(() => {
    let rawSlips = historyData?.historical_slips || [];
    if (rawSlips.length > 0) {
      if (historyDate !== 'ALL') {
        rawSlips = rawSlips.filter((s) => !s.date || s.date === historyDate || s.date === 'Recent');
      }
      if (historyOutcome === 'WON') {
        return rawSlips.filter((s) => s.outcome_status === 'WON');
      }
      if (historyOutcome === 'LOST') {
        return rawSlips.filter((s) => s.outcome_status === 'LOST');
      }
      return rawSlips;
    }
    const historyList = historyData?.history || [];
    if (historyList.length === 0) return [];

    const groups = new Map<string, typeof historyList>();
    historyList.forEach((item) => {
      const dKey = item.date || (item.kickoff_at ? item.kickoff_at.slice(0, 10) : 'Recent');
      if (!groups.has(dKey)) groups.set(dKey, []);
      groups.get(dKey)!.push(item);
    });

    const slipsList: HistoricalSlipItem[] = [];
    groups.forEach((items, dKey) => {
      if (items.length >= 2) {
        const sortedBankers = [...items].sort((a, b) => b.probability - a.probability);
        const bCount = Math.min(3, sortedBankers.length);
        const bPicks = sortedBankers.slice(0, bCount);
        let combOdds = 1.0;
        bPicks.forEach((p) => { combOdds *= p.odds; });
        const avgProb = bPicks.reduce((acc, p) => acc + p.probability, 0) / bPicks.length;
        const allWon = bPicks.every((p) => p.outcome_status === 'WON');
        const unitPnl = allWon ? Math.round((combOdds - 1.0) * 100) / 100 : -1.0;

        slipsList.push({
          id: `hist-slip-${dKey}-banker`,
          title: `Safe Banker ${bCount === 3 ? 'Treble' : 'Double'}`,
          type: 'banker',
          badge: '75%+ Probability',
          description: `Top statistical certainty selections from ${dKey} matchday.`,
          date: dKey,
          total_odds: Math.round(combOdds * 100) / 100,
          win_probability: Math.round(avgProb * 10) / 10,
          selections_count: bCount,
          outcome_status: allWon ? 'WON' : 'LOST',
          unit_return: allWon ? `+${unitPnl}u` : `${unitPnl}u`,
          unit_pnl: unitPnl,
          audit_note: allWon
            ? `All ${bCount} legs hit cleanly! Settled at ${combOdds.toFixed(2)}x payout.`
            : `${bPicks.filter((p) => p.outcome_status === 'WON').length}/${bCount} legs won. Failed on ${bPicks.filter((p) => p.outcome_status !== 'WON').map((p) => p.fixture).join(', ')}.`,
          picks: bPicks.map((p) => ({
            match_id: p.match_id,
            fixture: p.fixture,
            home_team: p.home_team,
            away_team: p.away_team,
            league_code: p.league_code,
            league_name: p.league_name,
            league_flag: p.league_flag,
            pick: p.pick,
            market: p.market,
            odds: p.odds,
            probability: p.probability,
            final_score: p.final_score,
            status: p.outcome_status,
            audit_note: p.audit_note,
          })),
        });

        const goalPicks = items.filter((p) => p.category === 'GOALS' || p.market === 'Totals' || p.market === 'BTTS' || p.pick.includes('Over') || p.pick.includes('Both Teams'));
        if (goalPicks.length >= 2) {
          const gSubset = goalPicks.slice(0, 3);
          let gOdds = 1.0;
          gSubset.forEach((p) => { gOdds *= p.odds; });
          const gProb = gSubset.reduce((acc, p) => acc + p.probability, 0) / gSubset.length;
          const gWon = gSubset.every((p) => p.outcome_status === 'WON');
          const gPnl = gWon ? Math.round((gOdds - 1.0) * 100) / 100 : -1.0;

          slipsList.push({
            id: `hist-slip-${dKey}-goals`,
            title: 'Goals Galore Combo',
            type: 'goals',
            badge: 'Over Goals & BTTS',
            description: `Curated high-scoring lines from ${dKey} matchday.`,
            date: dKey,
            total_odds: Math.round(gOdds * 100) / 100,
            win_probability: Math.round(gProb * 10) / 10,
            selections_count: gSubset.length,
            outcome_status: gWon ? 'WON' : 'LOST',
            unit_return: gWon ? `+${gPnl}u` : `${gPnl}u`,
            unit_pnl: gPnl,
            audit_note: gWon
              ? `All ${gSubset.length} goal selections cleared! Full slip won @ ${gOdds.toFixed(2)}.`
              : `${gSubset.filter((p) => p.outcome_status === 'WON').length}/${gSubset.length} legs won. Missed on ${gSubset.filter((p) => p.outcome_status !== 'WON').map((p) => p.fixture).join(', ')}.`,
            picks: gSubset.map((p) => ({
              match_id: p.match_id,
              fixture: p.fixture,
              home_team: p.home_team,
              away_team: p.away_team,
              league_code: p.league_code,
              league_name: p.league_name,
              league_flag: p.league_flag,
              pick: p.pick,
              market: p.market,
              odds: p.odds,
              probability: p.probability,
              final_score: p.final_score,
              status: p.outcome_status,
              audit_note: p.audit_note,
            })),
          });
        }
      } else if (items.length === 1) {
        const s = items[0];
        const sWon = s.outcome_status === 'WON';
        slipsList.push({
          id: `hist-slip-${dKey}-single`,
          title: `Single Banker: ${s.fixture}`,
          type: 'single_match',
          badge: 'Top Single Pick',
          description: `Primary standalone recommendation on ${dKey}.`,
          date: dKey,
          total_odds: s.odds,
          win_probability: s.probability,
          selections_count: 1,
          outcome_status: sWon ? 'WON' : 'LOST',
          unit_return: s.unit_return,
          unit_pnl: s.unit_pnl,
          audit_note: s.audit_note,
          picks: [{
            match_id: s.match_id,
            fixture: s.fixture,
            home_team: s.home_team,
            away_team: s.away_team,
            league_code: s.league_code,
            league_name: s.league_name,
            league_flag: s.league_flag,
            pick: s.pick,
            market: s.market,
            odds: s.odds,
            probability: s.probability,
            final_score: s.final_score,
            status: s.outcome_status,
            audit_note: s.audit_note,
          }],
        });
      }
    });

    if (historyList.length >= 3 && slipsList.length < 3) {
      const top3 = [...historyList].sort((a, b) => b.probability - a.probability).slice(0, 3);
      let cOdds = 1.0;
      top3.forEach((p) => { cOdds *= p.odds; });
      const cProb = top3.reduce((acc, p) => acc + p.probability, 0) / top3.length;
      const cWon = top3.every((p) => p.outcome_status === 'WON');
      const cPnl = cWon ? Math.round((cOdds - 1.0) * 100) / 100 : -1.0;

      slipsList.push({
        id: 'hist-slip-cross-treble',
        title: 'Multi-Day Safe Banker Treble',
        type: 'banker',
        badge: 'Highest Confidence',
        description: 'Highest-confidence mathematical selections across recent matchdays.',
        date: 'Recent',
        total_odds: Math.round(cOdds * 100) / 100,
        win_probability: Math.round(cProb * 10) / 10,
        selections_count: 3,
        outcome_status: cWon ? 'WON' : 'LOST',
        unit_return: cWon ? `+${cPnl}u` : `${cPnl}u`,
        unit_pnl: cPnl,
        audit_note: cWon
          ? `All 3 legs hit cleanly! Settled at ${cOdds.toFixed(2)}x payout.`
          : `${top3.filter((p) => p.outcome_status === 'WON').length}/3 legs won. Missed on ${top3.filter((p) => p.outcome_status !== 'WON').map((p) => p.fixture).join(', ')}.`,
        picks: top3.map((p) => ({
          match_id: p.match_id,
          fixture: p.fixture,
          home_team: p.home_team,
          away_team: p.away_team,
          league_code: p.league_code,
          league_name: p.league_name,
          league_flag: p.league_flag,
          pick: p.pick,
          market: p.market,
          odds: p.odds,
          probability: p.probability,
          final_score: p.final_score,
          status: p.outcome_status,
          audit_note: p.audit_note,
        })),
      });
    }

    let out = slipsList;
    if (historyDate !== 'ALL') {
      out = out.filter((s) => !s.date || s.date === historyDate || s.date === 'Recent');
    }
    if (historyOutcome === 'WON') {
      return out.filter((s) => s.outcome_status === 'WON');
    }
    if (historyOutcome === 'LOST') {
      return out.filter((s) => s.outcome_status === 'LOST');
    }
    return out;
  }, [historyData, historyOutcome, historyDate]);

  // If backend rankedPredictions is not yet populated (e.g. while server cache refreshes), derive from slips.picks
  const effectivePredictions = useMemo(() => {
    if (rankedPredictions && rankedPredictions.length > 0) {
      return rankedPredictions;
    }
    if (!slips || slips.length === 0) return [];

    const map = new Map<number, DailyRankedPrediction>();
    const FLAG_MAP: Record<string, string> = {
      EPL: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', LA_LIGA: '🇪🇸', SERIE_A: '🇮🇹', BUNDESLIGA: '🇩🇪', LIGUE_1: '🇫🇷',
      UCL: '🏆', UEL: '🇪🇺', UECL: '🏟️', ISL: '🇮🇳', MLS: '🇺🇸', BRA_SERIE_A: '🇧🇷', LIGA_ARG: '🇦🇷',
      SAUDI_PRO: '🇸🇦', ACL_ELITE: '🏆', ACL_TWO: '🏟️', J_LEAGUE: '🇯🇵',
    };

    slips.forEach((slip) => {
      slip.picks.forEach((pick) => {
        if (!map.has(pick.match_id)) {
          const probPct = pick.probability > 1 ? pick.probability : Math.round(pick.probability * 100);
          const evPct = Math.round(((probPct / 100) * pick.odds - 1) * 100);
          const parts = pick.fixture.split(' vs ');
          const home = parts[0] || 'Home';
          const away = parts[1] || 'Away';
          const isBanker = probPct >= 70;
          const isValue = evPct >= 5;

          const category: 'BANKER' | 'VALUE' | 'GOALS' | 'SAFETY' | 'MATCH_WINNER' =
            isBanker ? 'BANKER' : (isValue ? 'VALUE' : (pick.market.includes('Total') || pick.market.includes('BTTS') ? 'GOALS' : 'MATCH_WINNER'));

          const bestOutcome: RankedPredictionOutcome = {
            pick: pick.pick,
            market: pick.market,
            probability: probPct,
            odds: pick.odds,
            confidence: pick.confidence || 'HIGH',
            category,
            badge: isBanker ? '🌟 Top Banker' : (isValue ? '💎 Value Edge' : '⚽ Goals'),
            ev_edge: evPct > 0 ? `+${evPct}% Edge` : `${evPct}% Edge`,
            ai_score: Math.min(99, Math.round(probPct * 0.7 + Math.max(0, evPct) * 0.3)),
            status: pick.status || 'PENDING',
          };

          map.set(pick.match_id, {
            rank: 99,
            match_id: pick.match_id,
            fixture: pick.fixture,
            home_team: home,
            away_team: away,
            league_code: pick.league_code,
            league_name: pick.league,
            league_flag: FLAG_MAP[pick.league_code] || '⚽',
            kickoff_at: pick.kickoff_at,
            status: pick.status || 'SCHEDULED',
            best_outcome: bestOutcome,
            alternative_outcomes: [],
            projected_score: '2 - 1',
            ai_insight: `${pick.pick} carries ${probPct}% model certainty with statistical backing in ${pick.league}.`,
            sort_score: bestOutcome.ai_score,
          });
        }
      });
    });

    const list = Array.from(map.values()).sort((a, b) => b.sort_score - a.sort_score);
    list.forEach((item, idx) => {
      item.rank = idx + 1;
      item.is_nap_of_the_day = (idx === 0);
    });
    return list;
  }, [rankedPredictions, slips]);

  // Available unique leagues from predictions
  const availableLeagues = useMemo(() => {
    const map = new Map<string, { code: string; name: string; flag: string }>();
    effectivePredictions.forEach((p) => {
      if (!map.has(p.league_code)) {
        map.set(p.league_code, {
          code: p.league_code,
          name: p.league_name,
          flag: p.league_flag || '⚽',
        });
      }
    });
    return Array.from(map.values());
  }, [effectivePredictions]);

  // Separate active upcoming predictions from finished matches for Today/Future;
  // For Past Dates selected in the top date bar, display that date's predictions & slips settled with outcomes.
  const activePredictions = useMemo(() => {
    if (isPastDate) return effectivePredictions;
    const upcoming = effectivePredictions.filter((p) => p.status !== 'FINISHED');
    return upcoming.length > 0 ? upcoming : effectivePredictions;
  }, [effectivePredictions, isPastDate]);

  const finishedPredictionsToday = useMemo(() => {
    if (isPastDate) return [];
    return effectivePredictions.filter((p) => p.status === 'FINISHED');
  }, [effectivePredictions, isPastDate]);

  // Slips: for Today/Future show every slip with fully-pending ones first
  // (settled legs carry WON/LOST badges); for Past Dates show that date's slips
  const activeSlips = useMemo(() => {
    if (isPastDate) return slips;
    const pending = slips.filter((s) => !s.picks.some((p) => p.status === 'WON' || p.status === 'LOST'));
    const settled = slips.filter((s) => s.picks.some((p) => p.status === 'WON' || p.status === 'LOST'));
    return [...pending, ...settled];
  }, [slips, isPastDate]);

  // Filter and sort active predictions only
  const filteredPredictions = useMemo(() => {
    let list = [...activePredictions];

    // Filter by category
    if (filterMode === 'BANKERS') {
      list = list.filter(
        (p) =>
          p.best_outcome.category === 'BANKER' ||
          p.best_outcome.probability >= 70.0 ||
          p.best_outcome.confidence === 'VERY HIGH'
      );
    } else if (filterMode === 'VALUE') {
      list = list.filter(
        (p) =>
          p.best_outcome.category === 'VALUE' ||
          parseFloat(p.best_outcome.ev_edge.replace(/[^0-9.-]/g, '') || '0') > 0
      );
    } else if (filterMode === 'GOALS') {
      list = list.filter(
        (p) =>
          p.best_outcome.category === 'GOALS' ||
          p.best_outcome.market === 'Totals' ||
          p.best_outcome.market === 'BTTS'
      );
    } else if (filterMode === 'SAFETY') {
      list = list.filter(
        (p) =>
          p.best_outcome.category === 'SAFETY' ||
          p.best_outcome.market === 'Double Chance'
      );
    }

    // Filter by league
    if (selectedLeague !== 'ALL') {
      list = list.filter((p) => p.league_code === selectedLeague);
    }

    // Sort
    list.sort((a, b) => {
      if (sortMode === 'RANK') {
        return a.rank - b.rank;
      }
      if (sortMode === 'PROB_DESC') {
        return b.best_outcome.probability - a.best_outcome.probability;
      }
      if (sortMode === 'ODDS_DESC') {
        return b.best_outcome.odds - a.best_outcome.odds;
      }
      if (sortMode === 'EV_DESC') {
        const evA = parseFloat(a.best_outcome.ev_edge.replace(/[^0-9.-]/g, '') || '0');
        const evB = parseFloat(b.best_outcome.ev_edge.replace(/[^0-9.-]/g, '') || '0');
        return evB - evA;
      }
      return 0;
    });

    return list;
  }, [activePredictions, filterMode, selectedLeague, sortMode]);

  // KPI Metrics (Calculated exclusively on active upcoming matches)
  const totalAnalyzed = activePredictions.length;
  const topBankersCount = activePredictions.filter(
    (p) => p.best_outcome.category === 'BANKER' || p.best_outcome.probability >= 70
  ).length;
  const highValueCount = activePredictions.filter(
    (p) => parseFloat(p.best_outcome.ev_edge.replace(/[^0-9.-]/g, '') || '0') >= 5.0
  ).length;
  const napOfTheDay = activePredictions.find((p) => p.is_nap_of_the_day || p.rank === 1) || activePredictions[0];

  const handleCopyPrediction = (p: DailyRankedPrediction) => {
    const text = `🎯 TacticX AI Daily Pick [Rank #${p.rank}]\n⚽ ${p.fixture} (${p.league_name})\n💡 Best Outcome: ${p.best_outcome.pick} @ ${p.best_outcome.odds}\n📊 Probability: ${p.best_outcome.probability}%\n📈 EV Edge: ${p.best_outcome.ev_edge}\n🔮 Projected Score: ${p.projected_score}\n🧠 Insight: ${p.ai_insight}\n⚡ Verified by TacticX AI Engine`;
    navigator.clipboard.writeText(text);
    setCopiedId(p.match_id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleShareCustomPick = (p: DailyRankedPrediction) => {
    const mockSlip: DailyPredictionSlip = {
      title: `Rank #${p.rank}: ${p.fixture}`,
      type: 'single_match',
      badge: p.best_outcome.badge,
      description: p.ai_insight,
      total_odds: p.best_outcome.odds,
      win_probability: p.best_outcome.probability,
      selections_count: 1,
      rank: p.rank,
      ai_score: p.best_outcome.ai_score,
      ev_edge: p.best_outcome.ev_edge,
      risk_level: p.best_outcome.category === 'BANKER' ? 'LOW' : 'BALANCED',
      outcome_status: p.best_outcome.status,
      picks: [
        {
          match_id: p.match_id,
          fixture: p.fixture,
          league: p.league_name,
          league_code: p.league_code,
          pick: p.best_outcome.pick,
          market: p.best_outcome.market,
          probability: p.best_outcome.probability / 100,
          odds: p.best_outcome.odds,
          confidence: p.best_outcome.confidence,
          kickoff_at: p.kickoff_at,
          status: p.best_outcome.status,
        },
      ],
    };
    setSelectedSlipForShare(mockSlip);
  };

  const handleShareHistoricalSlip = (hs: HistoricalSlipItem) => {
    const modalSlip: DailyPredictionSlip = {
      title: `${hs.title} (${hs.date})`,
      type: hs.type,
      badge: hs.badge,
      description: hs.description,
      total_odds: hs.total_odds,
      win_probability: hs.win_probability,
      selections_count: hs.selections_count,
      outcome_status: (hs.outcome_status === 'WON' || hs.outcome_status === 'LOST') ? hs.outcome_status : 'PENDING',
      unit_pnl: hs.unit_return,
      source_tag: 'Settled Audit',
      risk_level: hs.type === 'banker' ? 'LOW' : 'BALANCED',
      picks: hs.picks.map((p) => ({
        match_id: p.match_id,
        fixture: p.fixture,
        league: p.league_name,
        league_code: p.league_code,
        pick: p.pick,
        market: p.market,
        probability: p.probability / 100,
        odds: p.odds,
        confidence: 'HIGH',
        status: (p.status === 'WON' || p.status === 'LOST') ? p.status : 'PENDING',
      })),
    };
    setSelectedSlipForShare(modalSlip);
  };

  const handleShareSharpPick = (p: SharpEVPick) => {
    setSelectedSlipForShare({
      title: `${p.fixture} (+${p.ev_pct.toFixed(1)}% EV)`,
      type: 'value',
      badge: p.market,
      description: `DraftKings @${p.bookmaker_odds.toFixed(2)} vs Fair @${p.fair_odds.toFixed(2)}`,
      total_odds: p.bookmaker_odds,
      win_probability: p.model_probability,
      selections_count: 1,
      ev_edge: p.ev_edge ? String(p.ev_edge) : `+${p.ev_pct.toFixed(1)}% EV`,
      recommended_stake: p.recommended_stake,
      source_tag: 'Sharp +EV Single',
      is_single_match: true,
      picks: [
        {
          match_id: p.match_id,
          fixture: p.fixture,
          home_team_logo: p.home_team_logo,
          away_team_logo: p.away_team_logo,
          league: p.league_name,
          league_code: p.league_code,
          pick: p.pick,
          market: p.market,
          probability: p.model_probability / 100,
          odds: p.bookmaker_odds,
          confidence: p.ev_pct >= 8 ? 'VERY HIGH' : 'HIGH',
          kickoff_at: p.kickoff_at,
          ev_edge: `+${p.ev_pct.toFixed(1)}% EV`,
        },
      ],
    });
  };

  const handleShareSharpComboSlip = (picksList: SharpEVPick[]) => {
    if (!picksList.length) return;
    let totalOdds = 1.0;
    let combinedProb = 1.0;
    picksList.forEach((p) => {
      totalOdds *= p.bookmaker_odds;
      combinedProb *= Math.max(0.1, p.model_probability / 100);
    });
    const avgEv = picksList.reduce((acc, p) => acc + p.ev_pct, 0) / picksList.length;
    setSelectedSlipForShare({
      title: `Sharp +EV ${picksList.length}-Fold Value Slip`,
      type: 'value',
      badge: 'CUSTOM +EV COMBO',
      description: 'Combined positive expected-value edges vs DraftKings',
      total_odds: Math.round(totalOdds * 100) / 100,
      win_probability: Math.round(combinedProb * 1000) / 10,
      selections_count: picksList.length,
      ev_edge: `+${avgEv.toFixed(1)}% Avg EV`,
      source_tag: 'Sharp +EV Slip',
      is_single_match: picksList.length === 1,
      picks: picksList.map((p) => ({
        match_id: p.match_id,
        fixture: p.fixture,
        home_team_logo: p.home_team_logo,
        away_team_logo: p.away_team_logo,
        league: p.league_name,
        league_code: p.league_code,
        pick: p.pick,
        market: p.market,
        probability: p.model_probability / 100,
        odds: p.bookmaker_odds,
        confidence: 'HIGH',
        kickoff_at: p.kickoff_at,
        ev_edge: `+${p.ev_pct.toFixed(1)}% EV`,
      })),
    });
  };

  const handleShareLiveOpp = (opp: LiveOpportunity) => {
    const impliedFair =
      opp.recommended_odds ??
      Math.round(Math.max(1.04, 100 / Math.max(10, Math.min(96, opp.recommended_probability))) * 100) / 100;
    const marketName = opp.recommended_market || 'Live Outcome';
    setSelectedSlipForShare({
      title: `LIVE ${opp.score} (${opp.minute}'): ${opp.fixture}`,
      type: 'goals',
      badge: 'LIVE FORM & H2H SIGNAL',
      description: opp.recommended_reason
        ? `${opp.recommended_reason} · Rem. xG: ${opp.remaining_expected_goals.toFixed(2)}`
        : `Remaining xG: ${opp.remaining_expected_goals.toFixed(2)}`,
      total_odds: impliedFair,
      win_probability: opp.recommended_probability,
      selections_count: 1,
      outcome_status: 'LIVE',
      source_tag: 'Live Form & H2H Engine',
      signals: opp.signals,
      is_single_match: true,
      picks: [
        {
          match_id: opp.match_id,
          fixture: opp.fixture,
          home_team_logo: opp.home_team_logo,
          away_team_logo: opp.away_team_logo,
          league: opp.league_name,
          league_code: opp.league_code,
          pick: opp.recommended_live_pick,
          market: marketName,
          probability: opp.recommended_probability / 100,
          odds: impliedFair,
          confidence: opp.alert_level === 'HIGH' ? 'VERY HIGH' : 'HIGH',
          status: 'LIVE',
        },
      ],
    });
  };

  const handleShareHistoricalMatchItem = (item: {
    match_id: number;
    fixture: string;
    home_team_logo?: string | null;
    away_team_logo?: string | null;
    league_name: string;
    league_code: string;
    pick: string;
    market: string;
    probability: number;
    odds: number;
    outcome_status: string;
    final_score: string;
    unit_return: string;
    audit_note: string;
  }) => {
    setSelectedSlipForShare({
      title: `${item.fixture} (${item.final_score})`,
      type: 'single_match',
      badge: item.market,
      description: item.audit_note,
      total_odds: item.odds,
      win_probability: item.probability,
      selections_count: 1,
      outcome_status: item.outcome_status === 'WON' ? 'WON' : 'LOST',
      unit_pnl: item.unit_return,
      source_tag: 'Settled Match Audit',
      is_single_match: true,
      picks: [
        {
          match_id: item.match_id,
          fixture: item.fixture,
          home_team_logo: item.home_team_logo,
          away_team_logo: item.away_team_logo,
          league: item.league_name,
          league_code: item.league_code,
          pick: item.pick,
          market: item.market,
          probability: item.probability / 100,
          odds: item.odds,
          confidence: 'HIGH',
          status: item.outcome_status === 'WON' ? 'WON' : 'LOST',
        },
      ],
    });
  };

  const handleShareLedgerBet = (b: UserBetItem) => {
    setSelectedSlipForShare({
      title: b.fixture,
      type: 'single_match',
      badge: b.market,
      description: b.notes || `${b.source_tab} tracked bet`,
      total_odds: b.odds_taken,
      win_probability: b.model_probability,
      selections_count: 1,
      outcome_status: b.status,
      unit_pnl: b.status === 'PENDING' ? undefined : `${b.unit_pnl >= 0 ? '+' : ''}${b.unit_pnl}u`,
      recommended_stake: `${b.stake_units}u`,
      clv_pct: b.clv_pct,
      source_tag: 'Personal Bet Ledger',
      is_single_match: true,
      picks: [
        {
          match_id: b.match_id || 0,
          fixture: b.fixture,
          league: b.league_name || b.league_code || 'Football',
          league_code: b.league_code || 'LEAGUE',
          pick: b.pick,
          market: b.market,
          probability: b.model_probability / 100,
          odds: b.odds_taken,
          confidence: 'HIGH',
          kickoff_at: b.kickoff_at,
          status: b.status,
        },
      ],
    });
  };

  const handleCopyHistoricalSlip = (hs: HistoricalSlipItem) => {
    const legsText = hs.picks
      .map(
        (p, idx) =>
          `  ${idx + 1}. ${p.fixture} (${p.league_name}) • ${p.pick} @ ${p.odds} [Score: ${p.final_score}] - ${
            p.status === 'WON' ? '✅ WON' : '❌ LOST'
          }`
      )
      .join('\n');
    const text = `🎟️ TacticX AI Historical Slip [${hs.outcome_status === 'WON' ? 'WON ✅' : 'LOST ❌'}]\n📋 ${
      hs.title
    } (${hs.badge})\n📅 Date: ${hs.date}\n💰 Combined Odds: @${hs.total_odds}\n📊 Probability: ${
      hs.win_probability
    }%\n\nSelections:\n${legsText}\n\n📝 Settlement: ${hs.audit_note}\n⚡ Verified by TacticX AI Engine`;
    navigator.clipboard.writeText(text);
    setCopiedSlipId(hs.id);
    setTimeout(() => setCopiedSlipId(null), 2500);
  };

  return (
    <section className="space-y-4">
      {/* 1. Header Banner & KPI Dashboard */}
      <div className="relative overflow-hidden rounded-2xl border border-[#242c3d] bg-gradient-to-br from-[#121622] via-[#101420] to-[#0d101a] p-4 sm:p-5 shadow-xl">
        <div className="absolute top-0 right-0 w-80 h-40 bg-[#C2FF38]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-[#C2FF38]/10 border border-[#C2FF38]/25 text-[#C2FF38] shadow-sm">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white font-sans flex items-center gap-2">
                  <span>Daily AI Predictions & Rankings</span>
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/30">
                    Live {getTimeZoneShortLabel(timeZone)} Feed
                  </span>
                </h2>
                <p className="text-xs text-slate-400 font-sans">
                  Mathematically ranked match outcomes, highest-confidence bankers, and EV edges powered by Poisson & situational models for {formatDayDisplay(dateStr, timeZone)}.
                </p>
              </div>
            </div>
          </div>

          {/* KPI Stat Chips */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-mono">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171c28] border border-[#262f42] text-slate-300">
              <Target className="w-3.5 h-3.5 text-[#C2FF38]" />
              <span>Analyzed:</span>
              {isLoading ? (
                <span className="inline-block w-8 h-3.5 bg-slate-700/60 rounded animate-pulse" />
              ) : (
                <span className="text-white font-bold">{totalAnalyzed} Matches</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171c28] border border-[#262f42] text-slate-300">
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>Top Bankers:</span>
              {isLoading ? (
                <span className="inline-block w-8 h-3.5 bg-slate-700/60 rounded animate-pulse" />
              ) : (
                <span className="text-amber-300 font-bold">{topBankersCount} High-Win</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#171c28] border border-[#262f42] text-slate-300">
              <TrendingUp className="w-3.5 h-3.5 text-[#C2FF38]" />
              <span>+EV Value:</span>
              {isLoading ? (
                <span className="inline-block w-8 h-3.5 bg-slate-700/60 rounded animate-pulse" />
              ) : (
                <span className="text-[#C2FF38] font-bold">{highValueCount} Picks</span>
              )}
            </div>
          </div>
        </div>

        {/* Primary View Switcher: Active Ranked Matches vs Combo Slips vs Prediction History */}
        <div className="mt-4 pt-3 border-t border-[#202738] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center p-1 rounded-xl bg-[#0b0e14] border border-[#202738] gap-1">
            <button
              onClick={() => setActiveTab('RANKED_MATCHES')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all ${
                activeTab === 'RANKED_MATCHES'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md shadow-[#C2FF38]/20 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Active AI Picks {isLoading ? '…' : `(${activePredictions.length})`}</span>
            </button>

            <button
              onClick={() => setActiveTab('SHARP_EV')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all ${
                activeTab === 'SHARP_EV'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md shadow-[#C2FF38]/20 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>Sharp +EV Board</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'SHARP_EV'
                  ? 'bg-[#0B101C]/20 text-[#0B101C]'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}>
                {isSharpLoading ? '…' : (sharpData?.total_sharp_picks ?? 0)}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('LIVE_INPLAY')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all ${
                activeTab === 'LIVE_INPLAY'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md shadow-[#C2FF38]/20 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-rose-400" />
              <span>Live In-Play Edge</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'LIVE_INPLAY'
                  ? 'bg-[#0B101C]/20 text-[#0B101C]'
                  : (liveData?.live_count ?? 0) > 0
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-[#1D1D22] text-slate-400'
              }`}>
                {isLiveLoading ? '…' : (liveData?.live_count ?? 0)}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('COMBO_SLIPS')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all ${
                activeTab === 'COMBO_SLIPS'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md shadow-[#C2FF38]/20 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Curated Slips & Accas {isLoading ? '…' : `(${activeSlips.length})`}</span>
            </button>

            <button
              onClick={() => setActiveTab('PREDICTION_HISTORY')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all ${
                activeTab === 'PREDICTION_HISTORY'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md shadow-[#C2FF38]/20 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Prediction Track Record</span>
              {historyData?.summary?.win_rate !== undefined && (
                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                  activeTab === 'PREDICTION_HISTORY'
                    ? 'bg-[#0B101C]/20 text-[#0B101C]'
                    : 'bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30'
                }`}>
                  {historyData.summary.win_rate}% Won
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('MY_LEDGER')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold transition-all ${
                activeTab === 'MY_LEDGER'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md shadow-[#C2FF38]/20 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 text-cyan-400" />
              <span>My Bet Ledger &amp; CLV</span>
              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full font-bold ${
                activeTab === 'MY_LEDGER'
                  ? 'bg-[#0B101C]/20 text-[#0B101C]'
                  : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
              }`}>
                {isLedgerLoading ? '…' : `${(ledgerData?.current_bankroll ?? 100).toFixed(1)}u`}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
            <Clock className="w-3 h-3 text-[#C2FF38]" />
            <span>Timezone:</span>
            <span className="text-[#C2FF38] font-bold">{getTimeZoneShortLabel(timeZone)} ({timeZone})</span>
          </div>
        </div>

        {ledgerToast && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 rounded-xl border border-[#C2FF38]/40 bg-[#C2FF38]/10 px-4 py-2 text-xs font-mono text-[#C2FF38] flex items-center justify-between gap-2"
          >
            <span>{ledgerToast}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setLedgerToast(null)}
              className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold px-2 py-1 rounded"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Finished Matches Notification Banner (Eliminated from Active Slips) */}
        {finishedPredictionsToday.length > 0 && activeTab !== 'PREDICTION_HISTORY' && (
          <div className="mt-3 p-3 rounded-xl bg-[#141a26] border border-[#243044] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-sans">
            <div className="flex items-center gap-2 text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-[#C2FF38] shrink-0" />
              <span>
                <strong className="text-white font-mono">{finishedPredictionsToday.length} matches</strong> finished earlier today.
                Fully-pending slips are listed first; settled legs carry WON / LOST badges.
              </span>
            </div>
            <button
              onClick={() => setActiveTab('PREDICTION_HISTORY')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1f2638] hover:bg-[#273044] text-[#C2FF38] border border-[#2b354e] font-mono font-semibold transition-colors shrink-0 text-xs"
            >
              <History className="w-3.5 h-3.5" />
              <span>View Settled Results & Audit ({finishedPredictionsToday.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 2. TAB A: RANKED MATCHES VIEW */}
      {activeTab === 'RANKED_MATCHES' && (
        <div className="space-y-4">
          {/* Spotlight: Today's #1 Ranked AI Lock (Nap of the Day) */}
          {napOfTheDay && (
            <div className="relative overflow-hidden rounded-2xl border-2 border-amber-500/40 bg-gradient-to-r from-amber-950/20 via-[#161a26] to-[#121520] p-4 sm:p-5 shadow-lg">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-mono font-bold">
                      <Flame className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      <span>RANK #1 • AI BET OF THE DAY</span>
                    </span>
                    <div className="flex items-center gap-1.5 text-xs text-slate-300 font-sans">
                      <LeagueLogo league={napOfTheDay.league_code} size="xs" />
                      <span>{napOfTheDay.league_name}</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white font-sans flex items-center gap-2.5">
                      <div className="flex items-center gap-2">
                        <TeamLogo teamName={napOfTheDay.home_team} logoUrl={napOfTheDay.home_team_logo} size="md" />
                        <span>{napOfTheDay.home_team}</span>
                      </div>
                      <span className="text-slate-500 font-mono text-xs">vs</span>
                      <div className="flex items-center gap-2">
                        <TeamLogo teamName={napOfTheDay.away_team} logoUrl={napOfTheDay.away_team_logo} size="md" />
                        <span>{napOfTheDay.away_team}</span>
                      </div>
                      {napOfTheDay.status === 'LIVE' && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono font-bold">
                          LIVE
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-slate-300 font-sans max-w-2xl mt-1.5">
                      {napOfTheDay.ai_insight}
                    </p>
                  </div>
                </div>

                {/* Right Pick Spotlight Metric Box */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 bg-[#0d1017]/90 p-3 rounded-xl border border-amber-500/30">
                  <div className="text-left sm:text-right">
                    <div className="text-[10px] font-mono uppercase text-slate-400 font-semibold">Recommended Pick</div>
                    <div className="text-sm sm:text-base font-bold text-[#C2FF38] font-sans">
                      {napOfTheDay.best_outcome.pick}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Proj. Score: <span className="text-white font-bold">{napOfTheDay.projected_score}</span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center px-3 py-1 bg-amber-500/15 rounded-lg border border-amber-500/30">
                    <span className="text-[10px] font-mono text-amber-300">ODDS</span>
                    <span className="text-base font-bold font-mono text-white">
                      {napOfTheDay.best_outcome.odds.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center px-3 py-1 bg-[#C2FF38]/15 rounded-lg border border-[#C2FF38]/30">
                    <span className="text-[10px] font-mono text-[#C2FF38]">WIN PROB</span>
                    <span className="text-base font-bold font-mono text-[#C2FF38]">
                      {napOfTheDay.best_outcome.probability}%
                    </span>
                  </div>

                  <button
                    onClick={() => handleCopyPrediction(napOfTheDay)}
                    className="p-2 rounded-lg bg-[#1c2230] hover:bg-[#252d40] text-slate-300 hover:text-white border border-[#2b354a] transition-colors"
                    title="Copy AI Prediction Details"
                  >
                    {copiedId === napOfTheDay.match_id ? (
                      <Check className="w-4 h-4 text-[#C2FF38]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Filter & Sort Bar */}
          <div className="rounded-2xl border border-[#2A2A32] bg-[#141822] p-3 space-y-3 shadow-sm">
            {/* 1. Ranking Filter Modes */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-mono text-slate-400 font-semibold flex items-center gap-1 mr-1">
                  <Filter className="w-3 h-3 text-[#C2FF38]" />
                  <span>Category:</span>
                </span>

                <button
                  onClick={() => setFilterMode('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-sans transition-all ${
                    filterMode === 'ALL'
                      ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                      : 'bg-[#18181D] text-slate-300 hover:bg-[#222228] border border-[#283244]'
                  }`}
                >
                  All Ranked ({rankedPredictions.length})
                </button>

                <button
                  onClick={() => setFilterMode('BANKERS')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-sans transition-all ${
                    filterMode === 'BANKERS'
                      ? 'bg-amber-400 text-[#0B101C] font-bold shadow-sm'
                      : 'bg-[#18181D] text-amber-300 hover:bg-[#222228] border border-amber-900/40'
                  }`}
                >
                  <Flame className="w-3 h-3" />
                  <span>Highest Possible / Bankers</span>
                </button>

                <button
                  onClick={() => setFilterMode('VALUE')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-sans transition-all ${
                    filterMode === 'VALUE'
                      ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                      : 'bg-[#18181D] text-[#C2FF38] hover:bg-[#222228] border border-emerald-900/40'
                  }`}
                >
                  <TrendingUp className="w-3 h-3" />
                  <span>High Value (+EV)</span>
                </button>

                <button
                  onClick={() => setFilterMode('GOALS')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-sans transition-all ${
                    filterMode === 'GOALS'
                      ? 'bg-sky-400 text-[#0B101C] font-bold shadow-sm'
                      : 'bg-[#18181D] text-sky-300 hover:bg-[#222228] border border-sky-900/40'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>Goal Outcomes</span>
                </button>

                <button
                  onClick={() => setFilterMode('SAFETY')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-sans transition-all ${
                    filterMode === 'SAFETY'
                      ? 'bg-indigo-400 text-[#0B101C] font-bold shadow-sm'
                      : 'bg-[#18181D] text-[#3b82f6] hover:bg-[#222228] border border-indigo-900/40'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>Double Chance</span>
                </button>
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-1.5 text-xs font-mono bg-[#0e1118] px-2.5 py-1 rounded-lg border border-[#242c3d]">
                <ArrowUpDown className="w-3 h-3 text-[#C2FF38]" />
                <span className="text-slate-400">Sort:</span>
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as RankingSortMode)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="RANK" className="bg-[#12151e]">AI Rank (#1 to #N)</option>
                  <option value="PROB_DESC" className="bg-[#12151e]">Win Probability %</option>
                  <option value="ODDS_DESC" className="bg-[#12151e]">Highest Odds</option>
                  <option value="EV_DESC" className="bg-[#12151e]">Maximum +EV Edge</option>
                </select>
              </div>
            </div>

            {/* 2. League-Wise Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1">
              <span className="text-xs font-mono text-slate-400 font-semibold whitespace-nowrap mr-1">
                League-Wise:
              </span>

              <button
                onClick={() => setSelectedLeague('ALL')}
                className={`px-2.5 py-1 rounded-lg text-xs font-sans whitespace-nowrap transition-colors ${
                  selectedLeague === 'ALL'
                    ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                    : 'bg-[#18181D] text-slate-300 hover:bg-[#222228] border border-[#262f42]'
                }`}
              >
                All Leagues
              </button>

              {availableLeagues.map((lg) => (
                <button
                  key={lg.code}
                  onClick={() => setSelectedLeague(lg.code)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-sans whitespace-nowrap transition-colors ${
                    selectedLeague === lg.code
                      ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                      : 'bg-[#18181D] text-slate-300 hover:bg-[#222228] border border-[#262f42]'
                  }`}
                >
                  <span>{lg.flag}</span>
                  <span>{lg.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Ranked Predictions Cards Grid */}
          {isLoading ? (
            <div className="p-6 rounded-2xl border border-[#2A2A32] bg-[#141822]">
              <LoadingSpinner label="Simulating Poisson Goals, Cross-Comp Form & Market Value..." />
            </div>
          ) : error ? (
            <div className="p-8 text-center rounded-2xl border border-rose-900/40 bg-[#161218] space-y-3">
              <XCircle className="w-8 h-8 text-rose-400 mx-auto" />
              <h4 className="font-semibold text-sm text-slate-200">Unable to Load Predictions</h4>
              <p className="text-xs text-rose-300">{error.message || 'Error communicating with AI engine.'}</p>
              {onRetry && (
                <button
                  onClick={onRetry}
                  className="px-4 py-1.5 rounded-lg bg-[#C2FF38] text-black font-bold text-xs hover:bg-[#1bc772] transition-colors"
                >
                  Retry Calculation
                </button>
              )}
            </div>
          ) : filteredPredictions.length === 0 ? (
            <div className="p-10 text-center rounded-2xl border border-[#2A2A32] bg-[#141822] space-y-2">
              <Info className="w-8 h-8 text-slate-500 mx-auto" />
              <h4 className="font-semibold text-sm text-slate-200">No Predictions Found for Filter</h4>
              <p className="text-xs text-slate-400">
                Try selecting "All Ranked" or another league from the filter bar above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredPredictions.map((pred) => {
                const ko = pred.kickoff_at ? formatDateTime(pred.kickoff_at, timeZone) : null;
                const isRank1 = pred.rank === 1;
                const isRank2 = pred.rank === 2;
                const isRank3 = pred.rank === 3;

                return (
                  <div
                    key={pred.match_id}
                    className={`rounded-2xl border transition-all duration-200 p-4 space-y-3 bg-[#131620] hover:bg-[#161a26] shadow-sm hover:border-[#C2FF38]/40 ${
                      isRank1
                        ? 'border-amber-500/50 ring-1 ring-amber-500/20'
                        : isRank2
                        ? 'border-slate-400/50'
                        : isRank3
                        ? 'border-amber-700/50'
                        : 'border-[#222228]'
                    }`}
                  >
                    {/* Top Row: Rank Badge, League, Kickoff Time, Status */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {/* Official Rank Badge */}
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${
                            isRank1
                              ? 'bg-amber-400 text-black shadow-sm'
                              : isRank2
                              ? 'bg-slate-300 text-black'
                              : isRank3
                              ? 'bg-amber-700 text-white'
                              : 'bg-[#1b202e] text-slate-300 border border-[#2a3448]'
                          }`}
                        >
                          Rank #{pred.rank}
                        </span>

                        <div className="flex items-center gap-1.5 text-xs text-slate-300 font-sans">
                          <LeagueLogo league={pred.league_code} size="xs" />
                          <span className="font-medium text-slate-200">{pred.league_name}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {ko && (
                          <span className="text-[11px] font-mono text-slate-400 bg-[#0f121a] px-2 py-0.5 rounded border border-[#222228]">
                            {ko.time}
                          </span>
                        )}

                        {pred.status === 'LIVE' ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/40 text-[10px] font-mono font-bold">
                            LIVE
                          </span>
                        ) : pred.status === 'FINISHED' ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#1D1D22] text-slate-400 border border-[#2A2A32] text-[10px] font-mono">
                            {pred.home_score !== null ? `${pred.home_score}-${pred.away_score}` : 'FT'}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Fixture Pairing */}
                    <div className="flex items-center justify-between gap-2 border-b border-[#202636] pb-2.5">
                      <div className="flex items-center gap-2 truncate">
                        <div className="flex items-center gap-1.5 truncate">
                          <TeamLogo teamName={pred.home_team} logoUrl={pred.home_team_logo} size="sm" />
                          <span className="font-bold text-sm text-white font-sans truncate">{pred.home_team}</span>
                        </div>
                        <span className="text-xs text-slate-500 font-mono">vs</span>
                        <div className="flex items-center gap-1.5 truncate">
                          <TeamLogo teamName={pred.away_team} logoUrl={pred.away_team_logo} size="sm" />
                          <span className="font-bold text-sm text-white font-sans truncate">{pred.away_team}</span>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                        Score Proj: <span className="text-[#C2FF38] font-bold">{pred.projected_score}</span>
                      </div>
                    </div>

                    {/* Primary Box: AI Best Possible Outcome */}
                    <div className="p-3 rounded-xl bg-[#0c0f16] border border-[#222a3c] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider font-semibold">
                          Optimal Outcome ({pred.best_outcome.market})
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.2 rounded-full font-bold ${
                            pred.best_outcome.category === 'BANKER'
                              ? 'bg-amber-400/20 text-amber-300 border border-amber-500/40'
                              : pred.best_outcome.category === 'VALUE'
                              ? 'bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/40'
                              : 'bg-sky-400/20 text-sky-300 border border-sky-500/40'
                          }`}
                        >
                          {pred.best_outcome.badge}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white font-sans">
                          {pred.best_outcome.pick}
                        </span>

                        <div className="flex items-center gap-1.5 font-mono">
                          <span className="text-xs px-2 py-0.5 rounded bg-[#181d2a] text-slate-200 font-bold border border-[#2b354a]">
                            @{pred.best_outcome.odds.toFixed(2)}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded bg-[#C2FF38]/10 text-[#C2FF38] font-bold border border-[#C2FF38]/30">
                            {pred.best_outcome.ev_edge}
                          </span>
                          {pred.best_outcome.recommended_stake && (
                            <span className="text-xs px-2 py-0.5 rounded bg-amber-400/10 text-amber-300 font-bold border border-amber-400/20" title="Quarter-Kelly Recommended Stake">
                              🎯 {pred.best_outcome.recommended_stake}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Probability Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                          <span>AI Certainty</span>
                          <span className="text-white font-bold">{pred.best_outcome.probability}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#181d2a] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              pred.best_outcome.probability >= 75
                                ? 'bg-[#C2FF38]'
                                : pred.best_outcome.probability >= 60
                                ? 'bg-[#C2FF38]'
                                : 'bg-amber-400'
                            }`}
                            style={{ width: `${Math.min(100, pred.best_outcome.probability)}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* AI Model Rationale */}
                    <p className="text-xs text-slate-400 font-sans leading-relaxed">
                      {pred.ai_insight}
                    </p>

                    {/* Most Probable Match Events & Top 3 Scorelines */}
                    {((pred.top_probable_events && pred.top_probable_events.length > 0) || (pred.top_scorelines && pred.top_scorelines.length > 0)) && (
                      <div className="pt-2 border-t border-[#1e2434] space-y-2">
                        {pred.top_probable_events && pred.top_probable_events.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                              Most Probable Events
                            </span>
                            <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                              {pred.top_probable_events.slice(0, 4).map((ev, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded bg-[#141925] text-slate-200 border border-[#242c3e]"
                                  title={ev.market}
                                >
                                  {ev.event} <span className="text-[#C2FF38] font-bold">{ev.probability}%</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {pred.top_scorelines && pred.top_scorelines.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                            <span className="text-slate-500">Top Scores:</span>
                            {pred.top_scorelines.map((sc, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded bg-[#181d2a] text-slate-300 border border-[#2A2A32]"
                              >
                                {sc.score} ({sc.probability}%)
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Alternative Viable Outcomes */}
                    {pred.alternative_outcomes && pred.alternative_outcomes.length > 0 && (
                      <div className="pt-2 border-t border-[#1e2434] flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="text-slate-500 text-[10px]">Alternatives:</span>
                        {pred.alternative_outcomes.map((alt, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-[#171b26] text-slate-300 border border-[#242c3e]"
                          >
                            {alt.pick} @{alt.odds.toFixed(2)} ({alt.probability}%)
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Actions: Copy & Share */}
                    <div className="pt-2 flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleCopyPrediction(pred)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#181d28] hover:bg-[#202738] text-slate-300 hover:text-white border border-[#262f42] transition-colors"
                        title="Copy prediction summary"
                      >
                        {copiedId === pred.match_id ? (
                          <>
                            <Check className="w-3 h-3 text-[#C2FF38]" />
                            <span className="text-[#C2FF38] font-bold">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => handleShareCustomPick(pred)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30 transition-colors"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share &amp; Copy Image</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. TAB B: CURATED COMBO SLIPS & ACCAS (DATE-WISE) */}
      {activeTab === 'COMBO_SLIPS' && (
        <div className="space-y-4">
          {/* Date-Wise Slip Selector Bar (Matches Top of Screen) */}
          <div className="rounded-2xl border border-[#2A2A32] bg-[#141822] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-sans">
              <Calendar className="w-4 h-4 text-[#C2FF38]" />
              <span className="font-bold text-white">Date-Wise Slips:</span>
              <span className="text-slate-400 font-mono text-[11px]">
                {formatDayDisplay(dateStr, timeZone)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
              {dateWiseTabs.map((tab) => {
                const isSelected = tab.dateStr === dateStr;
                return (
                  <button
                    key={tab.dateStr}
                    onClick={() => onDateChange?.(tab.dateStr)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-mono transition-all whitespace-nowrap flex flex-col items-center leading-tight ${
                      isSelected
                        ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                        : 'bg-[#0e121a] text-slate-300 hover:text-white border border-[#222a3a]'
                    }`}
                  >
                    <span className="text-[9px] uppercase tracking-wider opacity-85">{tab.relativeLabel}</span>
                    <span className="font-bold">{tab.dayMonthLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {isLoading ? (
              <div className="col-span-full p-8 rounded-2xl border border-[#2A2A32] bg-[#141822] text-center space-y-4">
                <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#C2FF38] border-t-transparent animate-spin" />
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-slate-200">
                    Building Date-Wise Accumulator Slips...
                  </h4>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Curating multi-leg bankers, goals combos, and value accas for {formatDayDisplay(dateStr, timeZone)}.
                  </p>
                </div>
              </div>
            ) : activeSlips.length === 0 ? (
              <div className="col-span-full p-10 text-center rounded-2xl border border-[#2A2A32] bg-[#141822] text-slate-400 text-xs font-sans">
                No accumulator slips generated for {formatDayDisplay(dateStr, timeZone)}.
              </div>
            ) : (
              activeSlips.map((slip, sIdx) => {
                const isSettledWon = slip.outcome_status === 'WON';
                const isSettledLost = slip.outcome_status === 'LOST';
                return (
                  <div
                    key={sIdx}
                    className={`rounded-2xl border p-4 space-y-3.5 flex flex-col justify-between shadow-sm transition-all ${
                      isSettledWon
                        ? 'border-[#C2FF38]/35 bg-gradient-to-b from-[#0f1917] via-[#141822] to-[#10141d]'
                        : isSettledLost
                        ? 'border-rose-500/35 bg-gradient-to-b from-[#1a1015] via-[#141822] to-[#10141d]'
                        : 'border-[#2A2A32] bg-[#141822] hover:bg-[#161b26]'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Top Row: Rank, Date & Odds / Outcome */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-[#1b202e] text-[#C2FF38] text-xs font-mono font-bold border border-[#262f42]">
                            Acca Rank #{slip.rank || sIdx + 1}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#171d2b] text-slate-300 border border-[#263145]">
                            {dateStr}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isSettledWon && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/40">
                              <CheckCircle2 className="w-3 h-3 text-[#C2FF38]" />
                              <span>WON</span>
                            </span>
                          )}
                          {isSettledLost && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              <XCircle className="w-3 h-3 text-rose-400" />
                              <span>LOST</span>
                            </span>
                          )}
                          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30">
                            Total @{slip.total_odds.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div>
                        <h4 className="font-bold text-sm text-white font-sans">{slip.title}</h4>
                        <p className="text-xs text-slate-400 font-sans mt-0.5">{slip.description}</p>
                      </div>

                      {/* Legs */}
                      <div className="space-y-2 pt-1">
                        {slip.picks.map((pick, pIdx) => {
                          const [homeTeam, awayTeam] = pick.fixture.includes(' vs ')
                            ? pick.fixture.split(' vs ')
                            : [pick.fixture, ''];
                          const winProbPct = pick.probability > 1
                            ? Math.round(pick.probability)
                            : Math.round(pick.probability * 100);
                          const legWon = pick.status === 'WON';
                          const legLost = pick.status === 'LOST';
                          return (
                            <Link
                              key={pIdx}
                              to={pick.match_id ? `/matches/${pick.match_id}` : '#'}
                              className={`p-2.5 rounded-xl border flex flex-col gap-1.5 text-xs font-sans transition-colors hover:border-[#C2FF38]/50 ${
                                legWon
                                  ? 'bg-[#0d1417] border-emerald-900/40'
                                  : legLost
                                  ? 'bg-[#170e13] border-rose-900/40'
                                  : 'bg-[#0d1017] border-[#1f2636]'
                              }`}
                            >
                              {/* Competition Header: League Logo + League Name */}
                              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#181f2c]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <LeagueLogo league={pick.league_code || pick.league} size="xs" />
                                  <span className="text-[10px] font-mono font-semibold text-slate-300 truncate">
                                    {pick.league || pick.league_code}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="text-[10px] font-mono text-[#C2FF38] font-semibold">
                                    {winProbPct}% Win
                                  </span>
                                  {(legWon || legLost) && (
                                    <span
                                      className={`text-[9px] font-mono font-bold px-1.5 py-0.2 rounded ${
                                        legWon
                                          ? 'bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30'
                                          : 'bg-rose-950 text-rose-300 border border-rose-800'
                                      }`}
                                    >
                                      {legWon ? 'WON' : 'LOST'}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Matchup & Recommended Pick */}
                              <div className="flex items-center justify-between gap-2">
                                <div className="truncate min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1.5 text-[11px] text-slate-200 font-medium truncate">
                                    {homeTeam && <TeamLogo teamName={homeTeam.trim()} logoUrl={pick.home_team_logo} size="xs" />}
                                    <span className="truncate">{homeTeam.trim()}</span>
                                    {awayTeam && (
                                      <>
                                        <span className="text-slate-500 text-[10px] font-mono">vs</span>
                                        <TeamLogo teamName={awayTeam.trim()} logoUrl={pick.away_team_logo} size="xs" />
                                        <span className="truncate">{awayTeam.trim()}</span>
                                      </>
                                    )}
                                  </div>
                                  <div className="font-bold text-white text-xs truncate">
                                    {pick.pick}
                                  </div>
                                </div>
                                <span className="font-mono text-[#C2FF38] font-bold whitespace-nowrap text-[11px] px-2 py-0.5 rounded bg-[#C2FF38]/10 border border-[#C2FF38]/30">
                                  @{pick.odds.toFixed(2)}
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>

                    {/* Slip Footer */}
                    <div className="pt-2 border-t border-[#1e2534] flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-slate-400">
                        Prob: <span className="text-white font-bold">{slip.win_probability}%</span>
                      </span>

                        <button
                          onClick={() => setSelectedSlipForShare(slip)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30 transition-colors"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>Share &amp; Copy Image</span>
                        </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 3B. TAB SHARP_EV: STRICT +EV BOARD VS BOOKMAKER ODDS + QUARTER-KELLY STAKES */}
      {activeTab === 'SHARP_EV' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-[#141824] via-[#10141f] to-[#0c0f18] p-4 sm:p-5 shadow-lg space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    <Flame className="w-4 h-4" />
                  </span>
                  <h3 className="font-bold text-white text-base font-sans">
                    Sharp +EV Value Board vs DraftKings Odds
                  </h3>
                </div>
                <p className="text-xs text-slate-400 font-sans mt-1">
                  Vig-free market implied edge, league calibration, Rest-Days Fatigue, Key Scorer Lineup checks, Quarter-Kelly stakes, and 1-click slip building / ledger logging.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[2.0, 5.0, 8.0].map((thr) => (
                  <button
                    key={thr}
                    onClick={() => setMinEvFilter(thr)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-all ${
                      minEvFilter === thr
                        ? 'bg-amber-400 text-[#0B101C] font-bold'
                        : 'bg-[#0b0e14] text-slate-300 border border-[#232b3d] hover:border-amber-500/40'
                    }`}
                  >
                    +{thr}% EV min
                  </button>
                ))}
                <button
                  onClick={handleSyncPrekickoff}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/20"
                  title="Sync ESPN 60-minute pre-kickoff Starting XIs & latest closing odds"
                >
                  <Zap className="w-3 h-3" />
                  <span>Sync 60m Lineups</span>
                </button>
                <button
                  onClick={() => refetchSharp()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#0b0e14] text-slate-300 border border-[#232b3d] hover:text-white"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Scan ({sharpData?.matches_scanned ?? 0})</span>
                </button>
              </div>
            </div>

            {/* Secondary Filter Bar: League, Market, Best/Match, Sort, Custom Combo Share */}
            <div className="pt-2 border-t border-[#1e2534] flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Sharp League Filter"
                  value={sharpLeague}
                  onChange={(e) => setSharpLeague(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-[#232b3d] text-slate-200 font-sans text-xs"
                >
                  <option value="ALL">All Leagues</option>
                  {(sharpData?.leagues || []).map((lg) => (
                    <option key={lg.code} value={lg.code}>
                      {lg.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sharp Market Filter"
                  value={sharpMarket}
                  onChange={(e) => setSharpMarket(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-[#232b3d] text-slate-200 font-sans text-xs"
                >
                  <option value="ALL">All Markets</option>
                  {(sharpData?.markets || ['1X2', 'Double Chance', 'Totals', 'Draw No Bet']).map((mk) => (
                    <option key={mk} value={mk}>
                      {mk}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sharp Sort Order"
                  value={sharpSortBy}
                  onChange={(e) => setSharpSortBy(e.target.value as 'ev_pct' | 'prob_desc' | 'kelly_desc')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0b0e14] border border-[#232b3d] text-slate-200 font-mono text-xs"
                >
                  <option value="ev_pct">Sort: Highest +EV%</option>
                  <option value="prob_desc">Sort: Highest Model Prob</option>
                  <option value="kelly_desc">Sort: Highest Kelly Units</option>
                </select>

                <button
                  onClick={() => setSharpBestPerMatch((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-xs border transition-colors ${
                    sharpBestPerMatch
                      ? 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/40 font-bold'
                      : 'bg-[#0b0e14] text-slate-300 border-[#232b3d]'
                  }`}
                >
                  {sharpBestPerMatch ? '✓ 1 Best Pick / Match' : '1 Best Pick / Match'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedSharpKeys.length > 0 && (
                  <button
                    onClick={() => {
                      const picked = (sharpData?.picks || []).filter((sp) =>
                        selectedSharpKeys.includes(`${sp.match_id}:${sp.pick}`)
                      );
                      handleShareSharpComboSlip(picked);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2FF38] text-[#0B101C] font-bold text-xs shadow-sm"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share {selectedSharpKeys.length}-Leg Sharp Slip (Copy Image)</span>
                  </button>
                )}
                {(sharpData?.picks?.length ?? 0) >= 2 && selectedSharpKeys.length === 0 && (
                  <button
                    onClick={() => handleShareSharpComboSlip((sharpData?.picks || []).slice(0, 3))}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/35 font-mono font-bold text-xs hover:bg-[#C2FF38]/25"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Top 3 +EV Slip</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {isSharpLoading ? (
            <div className="p-8 rounded-2xl border border-[#202738] bg-[#10141f] text-center text-sm text-slate-400 font-sans">
              Scanning bookmaker odds vs Dixon-Coles Poisson probabilities…
            </div>
          ) : (sharpData?.picks?.length ?? 0) === 0 ? (
            <div className="p-8 rounded-2xl border border-[#202738] bg-[#10141f] text-center text-sm text-slate-400 font-sans">
              No fixtures currently exceed +{minEvFilter}% EV for the active filters. Try lowering the EV filter or clearing league/market filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {(sharpData?.picks || []).slice(0, 24).map((p, idx) => {
                const homeCongested = Boolean(p.rest_days?.home?.congested);
                const awayCongested = Boolean(p.rest_days?.away?.congested);
                const sKey = `${p.match_id}:${p.pick}`;
                const isSelected = selectedSharpKeys.includes(sKey);
                return (
                  <div
                    key={`${p.match_id}-${p.market}-${idx}`}
                    className={`rounded-2xl border transition-all p-4 space-y-3 ${
                      isSelected
                        ? 'border-[#C2FF38]/60 bg-[#121a20]'
                        : 'border-[#232b3d] bg-[#111520] hover:border-amber-500/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-sans">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              setSelectedSharpKeys((prev) =>
                                prev.includes(sKey) ? prev.filter((k) => k !== sKey) : [...prev, sKey]
                              )
                            }
                            aria-label={`Select ${p.fixture} ${p.pick} for combo slip`}
                            className="rounded border-slate-600 bg-[#0b0e14] text-[#C2FF38]"
                          />
                          <LeagueLogo league={p.league_code} size="xs" />
                          <span>{p.league_name}</span>
                          <span>•</span>
                          <span className="font-mono">{formatDateTime(p.kickoff_at, timeZone).full}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white font-sans flex-wrap">
                          <span className="inline-flex items-center gap-1.5">
                            <TeamLogo teamName={p.home_team} logoUrl={p.home_team_logo ?? undefined} size="xs" />
                            <span>{p.home_team}</span>
                          </span>
                          <span className="text-slate-500 text-xs font-mono">vs</span>
                          <span className="inline-flex items-center gap-1.5">
                            <TeamLogo teamName={p.away_team} logoUrl={p.away_team_logo ?? undefined} size="xs" />
                            <span>{p.away_team}</span>
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/35 text-xs font-mono font-bold shrink-0">
                        +{p.ev_pct.toFixed(1)}% EV
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-[#0b0e14] border border-[#1d2332] text-center">
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">{p.market}</div>
                        <div className="text-xs font-bold text-amber-300 font-sans truncate" title={p.pick}>
                          {p.pick}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Model / Fair</div>
                        <div className="text-xs font-bold text-white font-mono">
                          {p.model_probability.toFixed(1)}% (@{p.fair_odds.toFixed(2)})
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">
                          Book / Vig-Free
                        </div>
                        <div className="text-xs font-bold text-[#C2FF38] font-mono">
                          @{p.bookmaker_odds.toFixed(2)} ({(p.devigged_implied_prob ?? p.market_implied_prob).toFixed(1)}%)
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Kelly Stake</div>
                        <div className="text-xs font-bold text-cyan-300 font-mono">
                          {p.recommended_stake}
                        </div>
                      </div>
                    </div>

                    {(homeCongested || awayCongested || (p.lineup_notes && p.lineup_notes.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-sans">
                        {homeCongested && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 font-mono">
                            Home Rest: {p.rest_days?.home?.rest_days}d (Fatigue)
                          </span>
                        )}
                        {awayCongested && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 font-mono">
                            Away Rest: {p.rest_days?.away?.rest_days}d (Fatigue)
                          </span>
                        )}
                        {(p.lineup_notes || []).map((note, nIdx) => (
                          <span key={nIdx} className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-500/25">
                            {note}
                          </span>
                        ))}
                      </div>
                    )}

                    {p.correlated_builders && p.correlated_builders.length > 0 && (
                      <div className="pt-2 border-t border-[#1e2534] flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono text-slate-400 uppercase mr-1">Same-Game Builders:</span>
                        {p.correlated_builders.map((b, bIdx) => (
                          <span
                            key={bIdx}
                            className="px-2 py-0.5 rounded-md bg-[#161c2c] text-slate-200 border border-[#27314a] text-[11px] font-mono"
                          >
                            {b.label}: <strong className="text-[#C2FF38]">{b.probability}%</strong>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="pt-1 flex items-center justify-end gap-2">
                      <button
                        onClick={() =>
                          handleLogBet({
                            match_id: p.match_id,
                            fixture: p.fixture,
                            home_team: p.home_team,
                            away_team: p.away_team,
                            league_code: p.league_code,
                            league_name: p.league_name,
                            kickoff_at: p.kickoff_at,
                            source_tab: 'SHARP_EV',
                            market: p.market,
                            pick: p.pick,
                            model_probability: p.model_probability,
                            odds_taken: p.bookmaker_odds,
                            stake_units: p.recommended_units || 1.0,
                            notes: `+${p.ev_pct.toFixed(1)}% EV vs Fair @${p.fair_odds.toFixed(2)}`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Log Bet ({p.recommended_stake})</span>
                      </button>

                      <button
                        onClick={() => handleShareSharpPick(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30 transition-colors"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share &amp; Copy Image</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3C. TAB LIVE_INPLAY: LIVE BIVARIATE POISSON + FORM & H2H OUTCOME SCANNER */}
      {activeTab === 'LIVE_INPLAY' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-rose-500/25 bg-gradient-to-br from-[#161320] via-[#10141f] to-[#0c0f18] p-4 sm:p-5 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30">
                    <Zap className="w-4 h-4" />
                  </span>
                  <h3 className="font-bold text-white text-base font-sans">
                    Live In-Play Form &amp; H2H Outcome Scanner
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/30 text-[10px] font-mono font-semibold">
                    Bivariate xG + Form + H2H
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-sans mt-1">
                  Auto-refreshes every 30s — splits remaining xG per team using cross-competition form, club H2H history, asymmetric red cards &amp; live SoT pressure to build high-probability live outcome slips.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start">
                <button
                  onClick={() => setLiveAlertsEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                    liveAlertsEnabled
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                      : 'bg-[#0b0e14] text-slate-300 border-[#232b3d]'
                  }`}
                >
                  {liveAlertsEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  <span>{liveAlertsEnabled ? 'Live Alerts On' : 'Live Alerts Off'}</span>
                </button>
                <button
                  onClick={() => refetchLive()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-[#0b0e14] text-slate-200 border border-[#232b3d] hover:border-rose-500/40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Refresh Live ({liveData?.live_count ?? 0})</span>
                </button>
              </div>
            </div>
          </div>

          {/* High-Probability Live Outcome Slips */}
          {(liveData?.live_slips?.length ?? 0) > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#C2FF38]" />
                  <h4 className="text-sm font-bold text-white font-sans">
                    High-Probability Live Outcome Slips (Form &amp; H2H Backed)
                  </h4>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {liveData?.live_slips?.length ?? 0} curated live slips
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {(liveData?.live_slips || []).map((slip, sIdx) => (
                  <div
                    key={`live-slip-${sIdx}`}
                    className="rounded-2xl border border-[#C2FF38]/30 bg-gradient-to-b from-[#131926] via-[#10141f] to-[#0c1018] p-4 space-y-3 flex flex-col justify-between shadow-md"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-mono font-bold border border-rose-500/35">
                            Live Slip #{slip.rank || sIdx + 1}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#182032] text-[#C2FF38] text-[10px] font-mono border border-[#273552]">
                            {slip.badge}
                          </span>
                        </div>
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30">
                          @{slip.total_odds.toFixed(2)} ({slip.win_probability}%)
                        </span>
                      </div>

                      <div>
                        <h5 className="font-bold text-sm text-white font-sans">{slip.title}</h5>
                        <p className="text-[11px] text-slate-400 font-sans mt-0.5 leading-relaxed">{slip.description}</p>
                      </div>

                      <div className="space-y-2">
                        {slip.picks.map((leg, lIdx) => {
                          const [hTeam, aTeam] = leg.fixture.includes(' vs ')
                            ? leg.fixture.split(' vs ')
                            : [leg.fixture, ''];
                          const legProbPct = leg.probability > 1 ? Math.round(leg.probability) : Math.round(leg.probability * 100);
                          return (
                            <Link
                              key={lIdx}
                              to={leg.match_id ? `/matches/${leg.match_id}` : '#'}
                              className="block p-2.5 rounded-xl bg-[#0a0e16] border border-[#1d2638] hover:border-[#C2FF38]/50 transition-colors space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 border-b border-[#172030] pb-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <LeagueLogo league={leg.league_code || leg.league} size="xs" />
                                  <span className="text-[10px] font-mono text-slate-300 truncate">{leg.league}</span>
                                </div>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 ${
                                    leg.is_live
                                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                                      : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                                  }`}
                                >
                                  {leg.is_live ? `LIVE ${leg.live_score || ''}` : 'PRE-MATCH'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center gap-1 text-[11px] text-slate-300 truncate">
                                    {hTeam && <TeamLogo teamName={hTeam.trim()} logoUrl={leg.home_team_logo} size="xs" />}
                                    <span className="truncate">{hTeam.trim()}</span>
                                    {aTeam && (
                                      <>
                                        <span className="text-slate-500 text-[10px] font-mono">vs</span>
                                        <TeamLogo teamName={aTeam.trim()} logoUrl={leg.away_team_logo} size="xs" />
                                        <span className="truncate">{aTeam.trim()}</span>
                                      </>
                                    )}
                                  </div>
                                  <div className="text-xs font-bold text-white truncate">{leg.pick}</div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-xs font-mono font-bold text-[#C2FF38]">@{leg.odds.toFixed(2)}</div>
                                  <div className="text-[10px] font-mono text-slate-400">{legProbPct}% Win</div>
                                </div>
                              </div>
                              {leg.reason && (
                                <div className="text-[10px] font-sans text-[#C2FF38]/90 leading-snug">
                                  {leg.reason}
                                </div>
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#1e2638] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-slate-400">
                        Slip Win Prob: <span className="text-white font-bold">{slip.win_probability}%</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {slip.picks[0] && (
                          <button
                            onClick={() => {
                              const lead = slip.picks[0];
                              const [ht, at] = lead.fixture.includes(' vs ') ? lead.fixture.split(' vs ') : [lead.fixture, 'Away'];
                              handleLogBet({
                                match_id: lead.match_id,
                                fixture: lead.fixture,
                                home_team: ht.trim(),
                                away_team: at.trim(),
                                league_code: lead.league_code,
                                league_name: lead.league,
                                source_tab: 'LIVE_INPLAY',
                                market: lead.market,
                                pick: lead.pick,
                                model_probability: lead.probability > 1 ? lead.probability : Math.round(lead.probability * 1000) / 10,
                                odds_taken: lead.odds,
                                stake_units: 1.0,
                                notes: `${slip.title} (${slip.win_probability}% slip prob)`,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Log</span>
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedSlipForShare(slip)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-[#C2FF38]/15 hover:bg-[#C2FF38]/25 text-[#C2FF38] border border-[#C2FF38]/35 transition-colors"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>Share &amp; Copy</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isLiveLoading ? (
            <div className="p-8 rounded-2xl border border-[#202738] bg-[#10141f] text-center text-sm text-slate-400 font-sans">
              Scanning live ESPN boxscores, club form &amp; H2H records…
            </div>
          ) : (liveData?.opportunities?.length ?? 0) === 0 ? (
            <div className="p-8 rounded-2xl border border-[#202738] bg-[#10141f] text-center text-sm text-slate-400 font-sans">
              No matches are currently LIVE or at HALFTIME across tracked leagues.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {(liveData?.opportunities || []).map((opp) => {
                const winProbs = opp.live_win_probs;
                const formEdge = opp.form_edge;
                const h2h = opp.h2h_insight;
                return (
                  <div
                    key={opp.match_id}
                    className={`rounded-2xl border transition-all p-4 space-y-3 ${
                      opp.alert_level === 'HIGH'
                        ? 'border-rose-500/50 bg-[#151220]'
                        : 'border-[#232b3d] bg-[#111520] hover:border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-sans flex-wrap">
                          <LeagueLogo league={opp.league_code} size="xs" />
                          <span>{opp.league_name}</span>
                          <span>•</span>
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono font-bold">
                            {opp.status} {typeof opp.minute === 'number' ? `${opp.minute}'` : opp.minute}
                          </span>
                          {opp.form_h2h_alignment_score !== undefined && (
                            <span className="px-1.5 py-0.5 rounded bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/30 font-mono font-bold">
                              Form+H2H {opp.form_h2h_alignment_score.toFixed(0)}%
                            </span>
                          )}
                          {opp.alert_level === 'HIGH' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono font-bold">
                              HIGH EDGE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white font-sans flex-wrap">
                          <span className="inline-flex items-center gap-1.5">
                            <TeamLogo teamName={opp.home_team} logoUrl={opp.home_team_logo ?? undefined} size="xs" />
                            <span>{opp.home_team}</span>
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[#0b0e14] border border-[#232b3d] font-mono text-amber-300">
                            {opp.score}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <TeamLogo teamName={opp.away_team} logoUrl={opp.away_team_logo ?? undefined} size="xs" />
                            <span>{opp.away_team}</span>
                          </span>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/35 text-xs font-mono font-bold shrink-0">
                        Next Goal {opp.next_goal_probability.toFixed(0)}%
                      </span>
                    </div>

                    {/* Live In-Play Telemetry Strip */}
                    <div className="grid grid-cols-5 gap-1.5 p-2.5 rounded-xl bg-[#0b0e14] border border-[#1d2332] text-center">
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">SoT</div>
                        <div className="text-xs font-bold text-white font-mono">
                          {opp.live_stats?.shots_on_target || '0 - 0'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Corners</div>
                        <div className="text-xs font-bold text-white font-mono">
                          {opp.live_stats?.corners || '0 - 0'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Reds</div>
                        <div className="text-xs font-bold text-rose-400 font-mono">
                          {opp.live_stats?.red_cards || '0 - 0'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Rem. xG (H/A)</div>
                        <div className="text-xs font-bold text-cyan-300 font-mono">
                          {opp.remaining_home_xg !== undefined && opp.remaining_away_xg !== undefined
                            ? `${opp.remaining_home_xg.toFixed(2)}/${opp.remaining_away_xg.toFixed(2)}`
                            : opp.remaining_expected_goals.toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">2+ Goals</div>
                        <div className="text-xs font-bold text-amber-300 font-mono">
                          {opp.two_more_goals_prob.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    {/* Real-Time Full-Time Outcome Matrix */}
                    {winProbs && (
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
                        <div className="p-1.5 rounded-lg bg-[#0d121c] border border-[#1d2638]">
                          <div className="text-[9px] font-mono text-slate-400">HOME WIN</div>
                          <div className="text-xs font-mono font-bold text-white">{winProbs.home_win.toFixed(1)}%</div>
                        </div>
                        <div className="p-1.5 rounded-lg bg-[#0d121c] border border-[#1d2638]">
                          <div className="text-[9px] font-mono text-slate-400">DRAW</div>
                          <div className="text-xs font-mono font-bold text-slate-300">{winProbs.draw.toFixed(1)}%</div>
                        </div>
                        <div className="p-1.5 rounded-lg bg-[#0d121c] border border-[#1d2638]">
                          <div className="text-[9px] font-mono text-slate-400">AWAY WIN</div>
                          <div className="text-xs font-mono font-bold text-white">{winProbs.away_win.toFixed(1)}%</div>
                        </div>
                        <div className="p-1.5 rounded-lg bg-[#0d121c] border border-[#1d2638]">
                          <div className="text-[9px] font-mono text-slate-400">1X SAFE</div>
                          <div className="text-xs font-mono font-bold text-[#C2FF38]">{winProbs.double_chance_1x.toFixed(1)}%</div>
                        </div>
                        <div className="p-1.5 rounded-lg bg-[#0d121c] border border-[#1d2638]">
                          <div className="text-[9px] font-mono text-slate-400">X2 SAFE</div>
                          <div className="text-xs font-mono font-bold text-[#C2FF38]">{winProbs.double_chance_x2.toFixed(1)}%</div>
                        </div>
                        <div className="p-1.5 rounded-lg bg-[#0d121c] border border-[#1d2638]">
                          <div className="text-[9px] font-mono text-slate-400">O{winProbs.next_line}G</div>
                          <div className="text-xs font-mono font-bold text-cyan-300">{winProbs.over_next_line.toFixed(1)}%</div>
                        </div>
                      </div>
                    )}

                    {/* Cross-Competition Form & H2H Intelligence */}
                    {(formEdge || h2h) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        {formEdge && (
                          <div className="p-2.5 rounded-xl bg-[#0d121b] border border-[#1d2638] space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono uppercase text-slate-400 font-semibold">
                                Cross-Comp Form
                              </span>
                              <span className="text-[10px] font-mono text-[#C2FF38]">
                                {formEdge.home_ppg.toFixed(2)} vs {formEdge.away_ppg.toFixed(2)} PPG
                              </span>
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-slate-300 truncate text-[10px]">{opp.home_team}</span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {(formEdge.home_form || []).slice(0, 5).map((r, ri) => (
                                    <span
                                      key={ri}
                                      className={`w-4 h-4 rounded flex items-center justify-center text-[9px] font-mono font-bold ${
                                        r === 'W'
                                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                          : r === 'D'
                                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                          : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {r}
                                    </span>
                                  ))}
                                </div>
                              </div>
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-slate-300 truncate text-[10px]">{opp.away_team}</span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {(formEdge.away_form || []).slice(0, 5).map((r, ri) => (
                                    <span
                                      key={ri}
                                      className={`w-4 h-4 rounded flex items-center justify-center text-[9px] font-mono font-bold ${
                                        r === 'W'
                                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                          : r === 'D'
                                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                          : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                      }`}
                                    >
                                      {r}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {h2h && (
                          <div className="p-2.5 rounded-xl bg-[#0d121b] border border-[#1d2638] space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono uppercase text-slate-400 font-semibold">
                                Club H2H History
                              </span>
                              <span className="text-[10px] font-mono text-amber-300">
                                {h2h.total_meetings} Meetings
                              </span>
                            </div>
                            <p className="text-[10px] font-sans text-slate-300 leading-snug">
                              {h2h.summary_text}
                            </p>
                            {h2h.recent_meetings?.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {h2h.recent_meetings.slice(0, 4).map((rm, rmi) => (
                                  <span
                                    key={rmi}
                                    className="px-1.5 py-0.5 rounded bg-[#151d2b] border border-[#253147] text-[9px] font-mono text-slate-300"
                                    title={`${rm.date} · ${rm.competition}: ${rm.home_team} vs ${rm.away_team}`}
                                  >
                                    {rm.home_score}-{rm.away_score}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Primary + Alternate Ranked Live Outcomes */}
                    <div className="space-y-2 pt-1">
                      <div className="p-2.5 rounded-xl bg-[#0d151a] border border-[#C2FF38]/30 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-mono uppercase text-slate-400">Top Live Lock:</span>
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/35 text-xs font-bold font-sans">
                              {opp.recommended_live_pick} ({opp.recommended_probability.toFixed(1)}%)
                            </span>
                            {opp.recommended_odds && (
                              <span className="text-[11px] font-mono font-bold text-slate-200">
                                @{opp.recommended_odds.toFixed(2)}
                              </span>
                            )}
                          </div>
                          {opp.recommended_market && (
                            <span className="text-[10px] font-mono text-slate-400">{opp.recommended_market}</span>
                          )}
                        </div>
                        {opp.recommended_reason && (
                          <div className="text-[11px] text-[#C2FF38]/90 font-sans">
                            {opp.recommended_reason}
                          </div>
                        )}
                      </div>

                      {(opp.top_live_outcomes?.length ?? 0) > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {opp.top_live_outcomes!.slice(1).map((alt, aIdx) => (
                            <button
                              key={aIdx}
                              onClick={() =>
                                handleLogBet({
                                  match_id: opp.match_id,
                                  fixture: opp.fixture,
                                  home_team: opp.home_team,
                                  away_team: opp.away_team,
                                  league_code: opp.league_code,
                                  league_name: opp.league_name,
                                  source_tab: 'LIVE_INPLAY',
                                  market: alt.market,
                                  pick: alt.pick,
                                  model_probability: alt.probability,
                                  odds_taken: alt.fair_odds,
                                  stake_units: 1.0,
                                  notes: `Live ${opp.score} @ ${opp.minute}' · ${alt.backing_reason}`,
                                })
                              }
                              title={`${alt.backing_reason} (Click to log bet)`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#151c2b] hover:bg-[#1b2538] text-slate-200 text-[10px] font-mono border border-[#26324a] transition-colors"
                            >
                              <Plus className="w-2.5 h-2.5 text-cyan-400" />
                              <span>{alt.pick}</span>
                              <span className="text-[#C2FF38] font-bold">{alt.probability.toFixed(1)}%</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-1">
                        {(opp.signals || []).map((sig, sIdx) => (
                          <span key={sIdx} className="px-2 py-0.5 rounded bg-[#161c2c] text-slate-300 text-[10px] font-mono border border-[#27314a]">
                            {sig}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-end gap-2">
                      <button
                        onClick={() =>
                          handleLogBet({
                            match_id: opp.match_id,
                            fixture: opp.fixture,
                            home_team: opp.home_team,
                            away_team: opp.away_team,
                            league_code: opp.league_code,
                            league_name: opp.league_name,
                            source_tab: 'LIVE_INPLAY',
                            market: opp.recommended_market || 'Live Outcome',
                            pick: opp.recommended_live_pick,
                            model_probability: opp.recommended_probability,
                            odds_taken:
                              opp.recommended_odds ??
                              Math.round(Math.max(1.04, 100 / Math.max(15, opp.recommended_probability)) * 100) / 100,
                            stake_units: 1.0,
                            notes: `Live ${opp.score} @ ${opp.minute}'`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Log Live Bet</span>
                      </button>

                      <button
                        onClick={() => handleShareLiveOpp(opp)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30 transition-colors"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share &amp; Copy Image</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. TAB C: PREDICTION TRACK RECORD & AUDITED HISTORY (DATE-WISE) */}
      {activeTab === 'PREDICTION_HISTORY' && (
        <div className="space-y-4">
          {/* Performance Summary Banner */}
          <div className="rounded-2xl border border-[#232b3d] bg-gradient-to-br from-[#121622] via-[#10141f] to-[#0c0f18] p-4 sm:p-5 shadow-lg space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/25">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <h3 className="font-bold text-white text-base font-sans">
                    Prediction Settlement Ledger & Accuracy (Date-Wise)
                  </h3>
                </div>
                <p className="text-xs text-slate-400 font-sans mt-1">
                  Immutable date-wise record of finished matches and slips evaluated against official full-time scorelines.
                </p>
              </div>

              {/* Date-Wise Selector (Matches Top of Screen Date Bar) */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                {dateWiseTabs
                  .filter((t) => t.dateStr <= todayStr)
                  .map((tab) => {
                    const isSelected = historyDate === tab.dateStr;
                    return (
                      <button
                        key={tab.dateStr}
                        onClick={() => {
                          setHistoryDate(tab.dateStr);
                          onDateChange?.(tab.dateStr);
                        }}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-mono transition-all whitespace-nowrap flex flex-col items-center leading-tight ${
                          isSelected
                            ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                            : 'bg-[#181d28] text-slate-300 hover:text-white border border-[#232a3a]'
                        }`}
                      >
                        <span className="text-[9px] uppercase tracking-wider opacity-85">{tab.relativeLabel}</span>
                        <span className="font-bold">{tab.dayMonthLabel}</span>
                      </button>
                    );
                  })}
                <button
                  onClick={() => setHistoryDate('ALL')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-mono transition-all whitespace-nowrap flex flex-col items-center leading-tight ${
                    historyDate === 'ALL'
                      ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                      : 'bg-[#181d28] text-slate-300 hover:text-white border border-[#232a3a]'
                  }`}
                >
                  <span className="text-[9px] uppercase tracking-wider opacity-85">ALL</span>
                  <span className="font-bold">DATES</span>
                </button>
              </div>
            </div>

            {/* KPI Performance Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Win Rate */}
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738] space-y-1">
                <div className="text-[10px] font-mono text-slate-400 uppercase">
                  {historySubTab === 'SLIPS' ? 'Slips Win Rate' : 'Matches Win Rate'}
                </div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-[#C2FF38]">
                  {historySubTab === 'SLIPS'
                    ? `${effectiveHistoricalSlips.length > 0 ? Math.round((effectiveHistoricalSlips.filter((s) => s.outcome_status === 'WON').length / effectiveHistoricalSlips.length) * 100) : 0}%`
                    : `${historyData?.summary?.win_rate ?? 0}%`}
                </div>
                <div className="text-[11px] font-sans text-slate-400">
                  {historySubTab === 'SLIPS' ? 'Accumulators & Combos' : 'Overall Single Picks'}
                </div>
              </div>

              {/* Record (Won / Lost) */}
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738] space-y-1">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Record (W / L)</div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-white flex items-center gap-2">
                  {historySubTab === 'SLIPS' ? (
                    <>
                      <span className="text-[#C2FF38]">{effectiveHistoricalSlips.filter((s) => s.outcome_status === 'WON').length}W</span>
                      <span className="text-slate-500">/</span>
                      <span className="text-rose-400">{effectiveHistoricalSlips.filter((s) => s.outcome_status === 'LOST').length}L</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#C2FF38]">{historyData?.summary?.won_count ?? 0}W</span>
                      <span className="text-slate-500">/</span>
                      <span className="text-rose-400">{historyData?.summary?.lost_count ?? 0}L</span>
                    </>
                  )}
                </div>
                <div className="text-[11px] font-sans text-slate-400">
                  {historySubTab === 'SLIPS' ? `${effectiveHistoricalSlips.length} Slips Evaluated` : `${historyData?.summary?.total_predictions ?? 0} Matches Settled`}
                </div>
              </div>

              {/* Net Profit Units */}
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738] space-y-1">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Net Return</div>
                <div
                  className={`text-xl sm:text-2xl font-bold font-mono ${
                    (historySubTab === 'SLIPS'
                      ? effectiveHistoricalSlips.reduce((acc, s) => acc + s.unit_pnl, 0)
                      : (historyData?.summary?.net_units_num ?? 0)) >= 0
                      ? 'text-[#C2FF38]'
                      : 'text-rose-400'
                  }`}
                >
                  {historySubTab === 'SLIPS'
                    ? `${effectiveHistoricalSlips.reduce((acc, s) => acc + s.unit_pnl, 0) >= 0 ? '+' : ''}${effectiveHistoricalSlips.reduce((acc, s) => acc + s.unit_pnl, 0).toFixed(2)}u`
                    : (historyData?.summary?.total_units ?? '+0.0u')}
                </div>
                <div className="text-[11px] font-sans text-slate-400">
                  {historySubTab === 'SLIPS' ? 'Cumulative Slips PnL' : `ROI: ${historyData?.summary?.roi_pct ?? 0}%`}
                </div>
              </div>

              {/* Banker Accuracy */}
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738] space-y-1">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Bankers Accuracy</div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-amber-300">
                  {historyData?.summary?.banker_win_rate ?? 0}%
                </div>
                <div className="text-[11px] font-sans text-slate-400">
                  Lock Picks (75%+ Prob)
                </div>
              </div>
            </div>

            {/* League Walk-Forward ROI & Brier Calibration Strip */}
            {!isCalibrationLoading && leagueCalibrationData && leagueCalibrationData.leagues.length > 0 && (
              <div className="pt-2 border-t border-[#1e2534] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-slate-300 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-[#C2FF38]" />
                    <span>League Calibration &amp; Level-1u ROI ({leagueCalibrationData.days}d • {leagueCalibrationData.total_evaluated} matches)</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">Lower Brier = Better Probability Calibration</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {leagueCalibrationData.leagues.slice(0, 10).map((lg) => (
                    <div key={lg.league_code} className="p-2.5 rounded-xl bg-[#0b0e14] border border-[#1f2637] space-y-1">
                      <div className="flex items-center justify-between gap-1 text-[11px] font-sans font-semibold text-white truncate">
                        <span className="truncate">{lg.league_name}</span>
                        <span className="text-[10px] font-mono text-slate-400">{lg.matches}m</span>
                      </div>
                      <div className="flex items-baseline justify-between text-xs font-mono">
                        <span className="text-[#C2FF38] font-bold">{lg.win_rate_pct}%</span>
                        <span className={lg.roi_pct >= 0 ? 'text-[#C2FF38]' : 'text-rose-400'}>
                          {lg.roi_pct >= 0 ? '+' : ''}{lg.roi_pct}% ROI
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Brier: {lg.avg_brier_score.toFixed(3)} • {lg.net_units >= 0 ? '+' : ''}{lg.net_units}u
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filter Toolbar: Outcome & League */}
            <div className="pt-2 border-t border-[#1e2534] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs font-sans">
                {(['ALL', 'WON', 'LOST'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setHistoryOutcome(mode)}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                      historyOutcome === mode
                        ? mode === 'WON'
                          ? 'bg-[#C2FF38] text-slate-950 shadow-sm font-bold'
                          : mode === 'LOST'
                          ? 'bg-rose-500 text-white shadow-sm font-bold'
                          : 'bg-[#C2FF38] text-[#0B101C] shadow-sm font-bold'
                        : 'bg-[#161a24] text-slate-300 hover:text-white border border-[#242c3c]'
                    }`}
                  >
                    {mode === 'ALL' ? 'All Settled' : mode === 'WON' ? 'Won Only ✅' : 'Lost Only ❌'}
                  </button>
                ))}
              </div>

              {/* League Selector */}
              <div className="flex items-center gap-2 text-xs font-sans">
                <span className="text-slate-400 font-mono">League:</span>
                <select
                  value={historyLeague}
                  onChange={(e) => setHistoryLeague(e.target.value)}
                  className="bg-[#0e121a] border border-[#242c3c] rounded-lg px-2.5 py-1 text-slate-200 text-xs focus:outline-none focus:border-[#C2FF38]"
                >
                  <option value="ALL">All Competitions</option>
                  <option value="EPL">Premier League</option>
                  <option value="LA_LIGA">La Liga</option>
                  <option value="SERIE_A">Serie A</option>
                  <option value="BUNDESLIGA">Bundesliga</option>
                  <option value="LIGUE_1">Ligue 1</option>
                  <option value="UCL">Champions League</option>
                  <option value="UEL">Europa League</option>
                  <option value="UECL">Conference League</option>
                  <option value="ACL_ELITE">AFC Champions League Elite</option>
                  <option value="ACL_TWO">AFC Champions League Two</option>
                  <option value="SAUDI_PRO">Saudi Pro League</option>
                  <option value="J_LEAGUE">Japanese J.League</option>
                  <option value="ISL">Indian Super League (ISL)</option>
                  <option value="MLS">Major League Soccer (MLS)</option>
                  <option value="BRA_SERIE_A">Brasileirão Série A</option>
                  <option value="LIGA_ARG">Liga Profesional Argentina</option>
                </select>

                <button
                  onClick={() => refetchHistory()}
                  className="p-1.5 rounded-lg bg-[#161a24] text-slate-300 hover:text-white border border-[#242c3c]"
                  title="Refresh track record"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Sub-tab Navigation: Slips History vs Matches History */}
          <div className="flex items-center gap-2 border-b border-[#1e2536] pb-3">
            <button
              onClick={() => setHistorySubTab('SLIPS')}
              className={`px-4 py-2 rounded-xl text-xs font-sans font-bold flex items-center gap-2 transition-all ${
                historySubTab === 'SLIPS'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md'
                  : 'bg-[#151924] text-slate-400 hover:text-white border border-[#232b3b]'
              }`}
            >
              <Ticket className="w-4 h-4" />
              <span>Suggested Multi-Leg Slips ({effectiveHistoricalSlips.length})</span>
            </button>

            <button
              onClick={() => setHistorySubTab('MATCHES')}
              className={`px-4 py-2 rounded-xl text-xs font-sans font-bold flex items-center gap-2 transition-all ${
                historySubTab === 'MATCHES'
                  ? 'bg-[#C2FF38] text-[#0B101C] shadow-md'
                  : 'bg-[#151924] text-slate-400 hover:text-white border border-[#232b3b]'
              }`}
            >
              <Target className="w-4 h-4" />
              <span>Individual Match Ledger ({historyData?.history?.length ?? 0})</span>
            </button>
          </div>

          {/* Tab 1: Historical Slips & Accumulators */}
          {historySubTab === 'SLIPS' && (
            <div>
              {isHistoryLoading ? (
                <div className="p-12 text-center rounded-2xl border border-[#2A2A32] bg-[#141822] space-y-3">
                  <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#C2FF38] border-t-transparent animate-spin" />
                  <p className="text-xs font-mono text-slate-300">
                    Auditing date-wise accumulator slips ({historyDate}) against official scorelines...
                  </p>
                </div>
              ) : effectiveHistoricalSlips.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-[#2A2A32] bg-[#141822] space-y-2">
                  <Ticket className="w-8 h-8 text-slate-500 mx-auto" />
                  <h4 className="font-bold text-sm text-white font-sans">No Settled Slips Found for {historyDate === 'ALL' ? 'Selected Filter' : formatDayDisplay(historyDate, timeZone)}</h4>
                  <p className="text-xs text-slate-400 font-sans max-w-sm mx-auto">
                    Select another date from the bar above (e.g. Yesterday 11 Oct or Sat 10 Oct) or view All Dates.
                  </p>
                  <button
                    onClick={() => {
                      setHistoryOutcome('ALL');
                      setHistoryLeague('ALL');
                      setHistoryDate('ALL');
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#C2FF38] text-[#0B101C]"
                  >
                    View All Dates
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {effectiveHistoricalSlips.map((slip) => {
                    const isSlipWon = slip.outcome_status === 'WON';
                    return (
                      <div
                        key={slip.id}
                        className={`rounded-2xl border p-4 space-y-3.5 shadow-sm transition-all flex flex-col justify-between ${
                          isSlipWon
                            ? 'border-[#C2FF38]/35 bg-gradient-to-b from-[#0f1917] via-[#0d141c] to-[#0B101C]'
                            : 'border-rose-500/35 bg-gradient-to-b from-[#1a1015] via-[#0f121a] to-[#0B101C]'
                        }`}
                      >
                        <div className="space-y-3">
                          {/* Header: Date, Badge, and Won/Lost Pill */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#171d2b] text-slate-300 border border-[#263145]">
                                {slip.date}
                              </span>
                              <span className="text-[10px] font-sans font-semibold px-2 py-0.5 rounded-full bg-[#1b2232] text-amber-300 border border-amber-500/25">
                                {slip.badge}
                              </span>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold tracking-wide shrink-0 ${
                                isSlipWon
                                  ? 'bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/40'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              }`}
                            >
                              {isSlipWon ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#C2FF38]" />
                                  <span>SLIP WON • {slip.unit_return}</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5 text-rose-400" />
                                  <span>SLIP LOST • {slip.unit_return}</span>
                                </>
                              )}
                            </span>
                          </div>

                          {/* Title & Multiplier */}
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="font-bold text-sm text-white font-sans flex items-center gap-1.5">
                                <Ticket className="w-4 h-4 text-[#C2FF38]" />
                                <span>{slip.title}</span>
                              </h4>
                              <p className="text-xs text-slate-400 font-sans mt-0.5 leading-snug">
                                {slip.description}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[10px] font-mono text-slate-400 uppercase">Total Odds</div>
                              <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-[#0c1017] text-[#C2FF38] border border-[#C2FF38]/30 inline-block">
                                @{slip.total_odds.toFixed(2)}
                              </span>
                            </div>
                          </div>

                          {/* Selections / Legs Breakdown */}
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between">
                              <span>Selections ({slip.selections_count} Legs):</span>
                              <span>Leg Outcome</span>
                            </div>

                            {slip.picks.map((pick, pIdx) => {
                              const legWon = pick.status === 'WON';
                              return (
                                <Link
                                  key={pIdx}
                                  to={pick.match_id ? `/matches/${pick.match_id}` : '#'}
                                  className={`p-2.5 rounded-xl border flex flex-col gap-1.5 text-xs font-sans transition-all hover:border-[#C2FF38]/50 ${
                                    legWon
                                      ? 'bg-[#0d1417]/80 border-emerald-900/30'
                                      : 'bg-[#170e13]/80 border-rose-900/30'
                                  }`}
                                >
                                  {/* Competition Header: League Logo + League Name */}
                                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#1a2230]/60">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <LeagueLogo league={pick.league_code || pick.league_name} size="xs" />
                                      <span className="text-[10px] font-mono font-semibold text-slate-300 truncate">
                                        {pick.league_name || pick.league_code}
                                      </span>
                                    </div>
                                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                      {pick.market}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                                      <TeamLogo teamName={pick.home_team} logoUrl={pick.home_team_logo} size="xs" />
                                      <span className="font-bold text-white truncate">{pick.home_team}</span>
                                      <span className="text-slate-500 text-[10px]">vs</span>
                                      <TeamLogo teamName={pick.away_team} logoUrl={pick.away_team_logo} size="xs" />
                                      <span className="font-bold text-white truncate">{pick.away_team}</span>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className="font-mono text-xs font-bold text-white px-1.5 py-0.2 rounded bg-[#090c12] border border-[#1f2636]">
                                        {pick.final_score}
                                      </span>
                                      <span
                                        className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-bold px-1.5 py-0.2 rounded ${
                                          legWon
                                            ? 'bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30'
                                            : 'bg-rose-950 text-rose-300 border border-rose-800'
                                        }`}
                                      >
                                        {legWon ? 'WON' : 'LOST'}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-[#1a2230]/60">
                                    <span className="text-[#C2FF38] font-semibold text-[11px] truncate">
                                      {pick.pick}
                                    </span>
                                    <span className="font-mono text-slate-300 text-[11px] font-bold">
                                      @{pick.odds.toFixed(2)}
                                    </span>
                                  </div>

                                  {pick.audit_note && (
                                    <p className="text-[10px] text-slate-400 font-sans leading-tight">
                                      {pick.audit_note}
                                    </p>
                                  )}
                                </Link>
                              );
                            })}
                          </div>
                        </div>

                        {/* Settlement Note & Action Buttons */}
                        <div className="pt-2.5 border-t border-[#1c2333] space-y-2">
                          <div className="text-[11px] text-slate-300 font-sans leading-relaxed">
                            <strong className="text-white">Settlement Audit: </strong>
                            {slip.audit_note}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <button
                              onClick={() => handleCopyHistoricalSlip(slip)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#181d28] hover:bg-[#202738] text-slate-300 hover:text-white border border-[#262f42] transition-colors"
                              title="Copy slip details"
                            >
                              {copiedSlipId === slip.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#C2FF38]" />
                                  <span className="text-[#C2FF38] font-bold">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy Slip</span>
                                </>
                              )}
                            </button>

                            <button
                              onClick={() => handleShareHistoricalSlip(slip)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30 transition-colors"
                            >
                              <Share2 className="w-3 h-3" />
                              <span>Share &amp; Copy Image</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Individual Matches History */}
          {historySubTab === 'MATCHES' && (
            <div>
              {isHistoryLoading ? (
                <div className="p-12 text-center rounded-2xl border border-[#2A2A32] bg-[#141822] space-y-3">
                  <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#C2FF38] border-t-transparent animate-spin" />
                  <p className="text-xs font-mono text-slate-300">
                    Auditing date-wise predictions ({historyDate}) against canonical scorelines...
                  </p>
                </div>
              ) : !historyData?.history || historyData.history.length === 0 ? (
                <div className="p-12 text-center rounded-2xl border border-[#2A2A32] bg-[#141822] space-y-2">
                  <CheckCircle2 className="w-8 h-8 text-slate-500 mx-auto" />
                  <h4 className="font-bold text-sm text-white font-sans">No Settled Matches Found for {historyDate === 'ALL' ? 'Selected Filter' : formatDayDisplay(historyDate, timeZone)}</h4>
                  <p className="text-xs text-slate-400 font-sans max-w-sm mx-auto">
                    Select another date from the bar above (e.g. Yesterday 11 Oct or Sat 10 Oct) or view All Dates.
                  </p>
                  <button
                    onClick={() => {
                      setHistoryOutcome('ALL');
                      setHistoryLeague('ALL');
                      setHistoryDate('ALL');
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#C2FF38] text-[#0B101C]"
                  >
                    View All Dates
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {historyData.history.map((item) => {
                    const isWon = item.outcome_status === 'WON';
                    return (
                      <div
                        key={item.match_id}
                        className={`rounded-2xl border p-4 space-y-3 shadow-sm transition-all ${
                          isWon
                            ? 'border-[#C2FF38]/30 bg-gradient-to-b from-[#101918] to-[#0e141a]'
                            : 'border-rose-500/30 bg-gradient-to-b from-[#1a1014] to-[#0e141a]'
                        }`}
                      >
                        {/* Header: League & Status Banner */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs text-slate-300 font-sans">
                            <LeagueLogo league={item.league_code} size="xs" />
                            <span className="font-semibold text-slate-200">{item.league_name}</span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold tracking-wide ${
                                isWon
                                  ? 'bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/40'
                                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              }`}
                            >
                              {isWon ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-[#C2FF38]" />
                                  <span>CORRECT • {item.unit_return}</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3 h-3 text-rose-400" />
                                  <span>WRONG • {item.unit_return}</span>
                                </>
                              )}
                            </span>
                          </div>
                        </div>

                        {/* Fixture & Final Score */}
                        <div className="p-2.5 rounded-xl bg-[#0b0e14]/90 border border-[#1e2536] flex items-center justify-between gap-3">
                          <div className="truncate min-w-0">
                            <div className="flex items-center gap-2 truncate">
                              <div className="flex items-center gap-1.5 truncate">
                                <TeamLogo teamName={item.home_team} logoUrl={item.home_team_logo} size="sm" />
                                <span className="text-xs font-bold text-white truncate font-sans">{item.home_team}</span>
                              </div>
                              <span className="text-[10px] text-slate-500 font-mono">vs</span>
                              <div className="flex items-center gap-1.5 truncate">
                                <TeamLogo teamName={item.away_team} logoUrl={item.away_team_logo} size="sm" />
                                <span className="text-xs font-bold text-white truncate font-sans">{item.away_team}</span>
                              </div>
                            </div>
                            {item.kickoff_at && (
                              <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                                {formatDateTime(item.kickoff_at, timeZone).full}
                              </div>
                            )}
                          </div>

                          {/* Prominent Full Time Score */}
                          <div className="text-right shrink-0">
                            <div className="text-[10px] font-mono text-slate-400 uppercase">Final Score</div>
                            <div className="text-base font-bold font-mono text-white px-2 py-0.5 rounded bg-[#171c26] border border-[#262f42]">
                              {item.final_score}
                            </div>
                          </div>
                        </div>

                        {/* Pick Details */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-sans">
                            <span className="text-slate-400 text-[11px]">Pre-Match Prediction:</span>
                            <span className="font-mono text-slate-300 text-[11px]">
                              Prob: <strong className="text-white">{item.probability}%</strong>
                            </span>
                          </div>

                          <div className="p-2 rounded-xl bg-[#131722] border border-[#232c3e] flex items-center justify-between gap-2">
                            <div>
                              <div className="font-bold text-xs text-[#C2FF38] font-sans">
                                {item.pick}
                              </div>
                              <div className="text-[10px] font-mono text-slate-400">
                                {item.market}
                              </div>
                            </div>

                            <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-[#0b0e14] text-white border border-[#1f2636]">
                              @{item.odds.toFixed(2)}
                            </span>
                          </div>
                        </div>

                        {/* Post-Match Settlement Note & Share Button */}
                        <div className="pt-2 border-t border-[#1c2230] flex items-center justify-between gap-2 text-xs font-sans text-slate-300">
                          <p className="text-[11px] leading-relaxed text-slate-300 flex-1">
                            {item.audit_note}
                          </p>
                          <button
                            onClick={() => handleShareHistoricalMatchItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30 shrink-0"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Share &amp; Copy Image</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. TAB MY_LEDGER: PERSONAL BET LEDGER, DAILY EXPOSURE GUARD & CLV */}
      {activeTab === 'MY_LEDGER' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-[#121824] via-[#10141f] to-[#0c0f18] p-4 sm:p-5 shadow-lg space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <h3 className="font-bold text-white text-base font-sans">
                    Personal Bet Ledger &amp; Closing Line Value (CLV)
                  </h3>
                </div>
                <p className="text-xs text-slate-400 font-sans mt-1">
                  Track every logged bet in local SQLite, enforce the 8.0u daily exposure guard, auto-settle finished fixtures, and measure CLV% vs kickoff closing prices.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleSyncPrekickoff}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-[#0b0e14] text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/15"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Sync Closing Odds</span>
                </button>
                <button
                  onClick={handleSettleAndRefreshClv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold bg-[#C2FF38] text-[#0B101C] hover:bg-[#a8e62e]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Settle &amp; Refresh CLV</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Bankroll</div>
                <div className="text-lg font-bold font-mono text-white">
                  {(ledgerData?.current_bankroll ?? 100).toFixed(2)}u
                </div>
                <div className="text-[10px] font-sans text-slate-400">Start: 100.0u</div>
              </div>
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Realized PnL</div>
                <div className={`text-lg font-bold font-mono ${(ledgerData?.net_units ?? 0) >= 0 ? 'text-[#C2FF38]' : 'text-rose-400'}`}>
                  {(ledgerData?.net_units ?? 0) >= 0 ? '+' : ''}{(ledgerData?.net_units ?? 0).toFixed(2)}u
                </div>
                <div className="text-[10px] font-sans text-slate-400">ROI: {ledgerData?.roi_pct ?? 0}%</div>
              </div>
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Record</div>
                <div className="text-lg font-bold font-mono text-white">
                  {ledgerData?.won ?? 0}W / {ledgerData?.lost ?? 0}L
                </div>
                <div className="text-[10px] font-sans text-slate-400">
                  Win Rate: {ledgerData?.win_rate_pct ?? 0}% • {ledgerData?.pending ?? 0} Open
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738]">
                <div className="text-[10px] font-mono text-slate-400 uppercase">Avg CLV</div>
                <div className={`text-lg font-bold font-mono ${(ledgerData?.avg_clv_pct ?? 0) >= 0 ? 'text-[#C2FF38]' : 'text-rose-400'}`}>
                  {ledgerData?.avg_clv_pct !== null && ledgerData?.avg_clv_pct !== undefined
                    ? `${ledgerData.avg_clv_pct >= 0 ? '+' : ''}${ledgerData.avg_clv_pct}%`
                    : '—'}
                </div>
                <div className="text-[10px] font-sans text-slate-400">{ledgerData?.clv_sample_count ?? 0} closing lines</div>
              </div>
              <div className="p-3 rounded-xl bg-[#0e121a] border border-[#202738] col-span-2">
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
                  <span>Daily Exposure Guard</span>
                  <span className={ledgerData?.exposure_warning ? 'text-rose-400 font-bold' : 'text-cyan-300'}>
                    {ledgerData?.today_exposure_units ?? 0}u / {ledgerData?.daily_exposure_cap ?? 8.0}u cap
                  </span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-[#1a2234] overflow-hidden">
                  <div
                    className={`h-full transition-all ${ledgerData?.exposure_warning ? 'bg-rose-500' : 'bg-[#C2FF38]'}`}
                    style={{
                      width: `${Math.min(100, ((ledgerData?.today_exposure_units ?? 0) / (ledgerData?.daily_exposure_cap || 8.0)) * 100)}%`,
                    }}
                  />
                </div>
                <div className="text-[10px] font-sans text-slate-400 mt-1">
                  {ledgerData?.exposure_warning
                    ? 'Over daily risk cap — consider trimming correlated exposure.'
                    : 'Healthy daily exposure headroom remaining.'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#1e2534] text-xs">
              {(['ALL', 'PENDING', 'WON', 'LOST'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setLedgerFilterStatus(st)}
                  className={`px-3 py-1 rounded-lg font-mono font-semibold ${
                    ledgerFilterStatus === st
                      ? 'bg-[#C2FF38] text-[#0B101C] font-bold'
                      : 'bg-[#0b0e14] text-slate-300 border border-[#232b3d]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {isLedgerLoading ? (
            <div className="p-8 rounded-2xl border border-[#202738] bg-[#10141f] text-center text-sm text-slate-400">
              Loading Personal Bet Ledger…
            </div>
          ) : (ledgerData?.bets || []).filter((b) => ledgerFilterStatus === 'ALL' || b.status === ledgerFilterStatus).length === 0 ? (
            <div className="p-8 rounded-2xl border border-[#202738] bg-[#10141f] text-center text-sm text-slate-400">
              No bets logged yet for this filter. Click <strong>Log Bet</strong> on any Sharp +EV or Live In-Play card to track stakes &amp; CLV.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {(ledgerData?.bets || [])
                .filter((b) => ledgerFilterStatus === 'ALL' || b.status === ledgerFilterStatus)
                .map((b) => (
                  <div key={b.id} className="rounded-2xl border border-[#232b3d] bg-[#111520] p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                          <span className="px-1.5 py-0.5 rounded bg-[#161c2c] text-cyan-300 border border-[#27314a]">{b.source_tab}</span>
                          <span>{b.league_name || b.league_code}</span>
                          <span>•</span>
                          <span>{b.market}</span>
                        </div>
                        <div className="text-sm font-bold text-white font-sans mt-0.5">{b.fixture}</div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                          b.status === 'WON'
                            ? 'bg-[#C2FF38]/20 text-[#C2FF38] border-[#C2FF38]/40'
                            : b.status === 'LOST'
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                            : b.status === 'VOID'
                            ? 'bg-slate-700/40 text-slate-300 border-slate-600'
                            : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                        }`}
                      >
                        {b.status}{b.status !== 'PENDING' ? ` (${b.unit_pnl >= 0 ? '+' : ''}${b.unit_pnl}u)` : ''}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-[#0b0e14] border border-[#1d2332] text-center">
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Pick</div>
                        <div className="text-xs font-bold text-[#C2FF38] truncate" title={b.pick}>{b.pick}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Taken @</div>
                        <div className="text-xs font-bold text-white font-mono">@{b.odds_taken.toFixed(2)}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">Stake</div>
                        <div className="text-xs font-bold text-cyan-300 font-mono">{b.stake_units}u</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-mono text-slate-400 uppercase">CLV</div>
                        <div className={`text-xs font-bold font-mono ${
                          b.clv_pct === null || b.clv_pct === undefined
                            ? 'text-slate-500'
                            : b.clv_pct >= 0
                            ? 'text-[#C2FF38]'
                            : 'text-rose-400'
                        }`}>
                          {b.clv_pct !== null && b.clv_pct !== undefined ? `${b.clv_pct >= 0 ? '+' : ''}${b.clv_pct}%` : 'Pending'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                      <span className="truncate">{b.notes || 'Tracked local bet'}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleShareLedgerBet(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C2FF38]/10 hover:bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/30"
                        >
                          <Share2 className="w-3 h-3" />
                          <span>Share &amp; Copy Image</span>
                        </button>
                        <button
                          onClick={() => handleDeleteBet(b.id)}
                          className="p-1.5 rounded-lg bg-[#0b0e14] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-[#232b3d]"
                          aria-label={`Delete bet ${b.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Share Slip Modal */}
      {selectedSlipForShare && (
        <ShareSlipModal
          isOpen={!!selectedSlipForShare}
          slip={selectedSlipForShare}
          dateStr={dateStr}
          timeZone={timeZone}
          onClose={() => setSelectedSlipForShare(null)}
        />
      )}
    </section>
  );
};
