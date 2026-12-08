import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ticket,
  ShieldCheck,
  Zap,
  TrendingUp,
  Flame,
  CheckCircle2,
  XCircle,
  Clock,
  Activity,
  ChevronRight,
  Sparkles,
  Share2,
  Flag,
  Target,
  Trophy,
  Award,
  ArrowUpDown,
  Filter,
  Layers,
  RotateCcw,
  Calendar,
} from 'lucide-react';
import { DailyPredictionSlip } from '../../api/types';
import { formatDayDisplay } from '../../lib/utils';
import { ShareSlipModal } from './ShareSlipModal';
import { TeamLogo } from '../common/TeamLogo';
import { TeamLink } from '../common/TeamLink';
import { LeagueLogo } from '../common/LeagueLogo';

export interface DailyPredictionSlipsSectionProps {
  slips: DailyPredictionSlip[];
  dateStr: string;
  timeZone: 'UTC' | 'local' | string;
  isLoading?: boolean;
  onDateChange?: (date: string) => void;
}

export type SlipFilterType =
  | 'ALL'
  | 'SINGLE'
  | 'MULTI'
  | 'HIGH_WIN'
  | 'HIGH_ODDS'
  | 'WON'
  | 'LOST'
  | 'PENDING';

export type SlipSortType =
  | 'RANK'
  | 'ODDS_DESC'
  | 'WIN_DESC'
  | 'EV_DESC'
  | 'ODDS_ASC';

export const DailyPredictionSlipsSection: React.FC<DailyPredictionSlipsSectionProps> = ({
  slips,
  dateStr,
  timeZone,
  isLoading,
  onDateChange,
}) => {
  const navigate = useNavigate();
  const [selectedSlipForShare, setSelectedSlipForShare] = useState<DailyPredictionSlip | null>(null);
  const [expandedSlipKeys, setExpandedSlipKeys] = useState<Record<string, boolean>>({});
  const [activeFilter, setActiveFilter] = useState<SlipFilterType>('ALL');
  const [activeSort, setActiveSort] = useState<SlipSortType>('RANK');

  const toggleSlipDetails = (key: string) => {
    setExpandedSlipKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Filter and sort slips
  const filteredAndSortedSlips = useMemo(() => {
    if (!slips) return [];
    let list = [...slips];

    // Filter
    if (activeFilter === 'SINGLE') {
      list = list.filter((s) => s.is_single_match || s.selections_count === 1 || s.type === 'single_match');
    } else if (activeFilter === 'MULTI') {
      list = list.filter((s) => !s.is_single_match && s.selections_count > 1);
    } else if (activeFilter === 'HIGH_WIN') {
      list = list.filter((s) => s.win_probability >= 75);
    } else if (activeFilter === 'HIGH_ODDS') {
      list = list.filter((s) => s.total_odds >= 2.0);
    } else if (activeFilter === 'WON') {
      list = list.filter((s) => s.outcome_status === 'WON');
    } else if (activeFilter === 'LOST') {
      list = list.filter((s) => s.outcome_status === 'LOST');
    } else if (activeFilter === 'PENDING') {
      list = list.filter((s) => s.outcome_status === 'PENDING' || s.outcome_status === 'LIVE');
    }

    // Sort
    list.sort((a, b) => {
      if (activeSort === 'RANK') {
        return (a.rank ?? 99) - (b.rank ?? 99);
      }
      if (activeSort === 'ODDS_DESC') {
        return b.total_odds - a.total_odds;
      }
      if (activeSort === 'WIN_DESC') {
        return b.win_probability - a.win_probability;
      }
      if (activeSort === 'EV_DESC') {
        const evA = parseFloat(a.ev_edge?.replace(/[^0-9.-]/g, '') || '0');
        const evB = parseFloat(b.ev_edge?.replace(/[^0-9.-]/g, '') || '0');
        return evB - evA;
      }
      if (activeSort === 'ODDS_ASC') {
        return a.total_odds - b.total_odds;
      }
      return 0;
    });

    return list;
  }, [slips, activeFilter, activeSort]);

  // Counts for filter pills
  const counts = useMemo(() => {
    if (!slips) return { all: 0, single: 0, multi: 0, highWin: 0, highOdds: 0, won: 0, lost: 0, pending: 0 };
    return {
      all: slips.length,
      single: slips.filter((s) => s.is_single_match || s.selections_count === 1 || s.type === 'single_match').length,
      multi: slips.filter((s) => !s.is_single_match && s.selections_count > 1).length,
      highWin: slips.filter((s) => s.win_probability >= 75).length,
      highOdds: slips.filter((s) => s.total_odds >= 2.0).length,
      won: slips.filter((s) => s.outcome_status === 'WON').length,
      lost: slips.filter((s) => s.outcome_status === 'LOST').length,
      pending: slips.filter((s) => s.outcome_status === 'PENDING' || s.outcome_status === 'LIVE').length,
    };
  }, [slips]);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-6 animate-pulse space-y-4">
        <div className="h-5 w-48 bg-[#1D1D22] rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="h-52 bg-[#1D1D22] rounded-xl" />
          <div className="h-52 bg-[#1D1D22] rounded-xl" />
          <div className="h-52 bg-[#1D1D22] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!slips || slips.length === 0) {
    return null;
  }

  const getSlipIcon = (type: string) => {
    switch (type) {
      case 'banker':
        return <ShieldCheck className="w-4 h-4 text-[#FEE100]" />;
      case 'accumulator':
        return <Zap className="w-4 h-4 text-amber-400" />;
      case 'corners_cards':
        return <Flag className="w-4 h-4 text-[#3b82f6]" />;
      case 'goals':
        return <Flame className="w-4 h-4 text-rose-400" />;
      case 'value':
        return <TrendingUp className="w-4 h-4 text-[#FEE100]" />;
      case 'mega':
        return <Sparkles className="w-4 h-4 text-cyan-400" />;
      case 'single_match':
        return <Target className="w-4 h-4 text-[#FEE100]" />;
      default:
        return <Ticket className="w-4 h-4 text-blue-400" />;
    }
  };

  const getSlipBorder = (type: string) => {
    switch (type) {
      case 'banker':
        return 'border-[#FEE100]/30 hover:border-[#FEE100]/60 shadow-[0_0_15px_rgba(33,231,134,0.06)]';
      case 'accumulator':
        return 'border-amber-400/30 hover:border-amber-400/60 shadow-[0_0_15px_rgba(251,191,36,0.06)]';
      case 'corners_cards':
        return 'border-[#3b82f6]/30 hover:border-[#3b82f6]/60 shadow-[0_0_15px_rgba(192,132,252,0.06)]';
      case 'goals':
        return 'border-rose-400/30 hover:border-rose-400/60 shadow-[0_0_15px_rgba(244,63,94,0.06)]';
      case 'value':
        return 'border-[#FEE100]/30 hover:border-[#FEE100]/60 shadow-[0_0_15px_rgba(52,211,153,0.06)]';
      case 'mega':
        return 'border-cyan-400/30 hover:border-cyan-400/60 shadow-[0_0_15px_rgba(34,211,238,0.06)]';
      case 'single_match':
        return 'border-[#FEE100]/30 hover:border-[#FEE100]/60 shadow-[0_0_15px_rgba(33,231,134,0.06)]';
      default:
        return 'border-[#2A2A32] hover:border-[#3A3A45]';
    }
  };

  const renderOutcomeBadge = (status?: string) => {
    switch (status) {
      case 'WON':
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#FEE100]/20 text-[#FEE100] border border-[#FEE100]/30">
            <CheckCircle2 className="w-3 h-3 text-[#FEE100]" />
            <span>WON</span>
          </span>
        );
      case 'LOST':
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30">
            <XCircle className="w-3 h-3 text-rose-400" />
            <span>LOST</span>
          </span>
        );
      case 'LIVE':
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
            <Activity className="w-3 h-3 text-amber-400" />
            <span>LIVE</span>
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#1D1D22] text-slate-400 border border-[#2A2A32]">
            <Clock className="w-3 h-3 text-slate-400" />
            <span>UPCOMING</span>
          </span>
        );
    }
  };

  return (
    <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 sm:p-6 space-y-5 shadow-sm">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FEE100]/10 border border-[#FEE100]/20 flex items-center justify-center text-[#FEE100]">
            <Ticket className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-white font-sans flex items-center gap-2">
                <span>Daily AI Prediction Slips</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-[#FEE100]/20 text-[#FEE100] border border-[#FEE100]/30">
                  Parimatch Aligned
                </span>
              </h2>
            </div>
            <p className="text-xs text-slate-400 font-sans mt-0.5">
              Ranked AI betting slips with single match bets, accumulators & projected match statistics for {formatDayDisplay(dateStr, timeZone)}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onDateChange && (
            <div className="flex items-center gap-1.5 bg-[#0B0B0D] px-2.5 py-1 rounded-lg border border-[#2A2A32]">
              <Calendar className="w-3.5 h-3.5 text-[#FEE100]" />
              <input
                type="date"
                value={dateStr}
                min="2026-10-01"
                max="2026-11-05"
                onChange={(e) => {
                  if (e.target.value) {
                    onDateChange(e.target.value);
                  }
                }}
                className="bg-transparent text-xs text-slate-200 font-sans focus:outline-none cursor-pointer [color-scheme:dark]"
                title="Select date for daily prediction slips"
              />
            </div>
          )}

          <span className="text-[11px] font-mono text-[#FEE100] bg-[#FEE100]/10 px-2.5 py-1 rounded-md border border-[#FEE100]/20 font-bold">
            {slips.length} Slips Available
          </span>
        </div>
      </div>

      {/* Interactive Controls: Filter Tabs & Sort Dropdown */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-xl bg-[#0B0B0D] border border-[#2A2A32]">
        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
          <span className="text-[11px] font-mono text-slate-500 uppercase mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Filter:
          </span>
          <button
            onClick={() => setActiveFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
              activeFilter === 'ALL'
                ? 'bg-[#FEE100] text-[#0B0B0D] shadow-sm font-bold'
                : 'bg-[#141417] text-slate-300 hover:text-white border border-[#2A2A32]'
            }`}
          >
            <span>All</span>
            <span className="text-[10px] font-mono opacity-80">({counts.all})</span>
          </button>

          <button
            onClick={() => setActiveFilter('SINGLE')}
            className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
              activeFilter === 'SINGLE'
                ? 'bg-[#FEE100] text-[#0B0B0D] shadow-sm font-bold'
                : 'bg-[#141417] text-slate-300 hover:text-white border border-[#2A2A32]'
            }`}
          >
            <Target className="w-3 h-3" />
            <span>Single Matches</span>
            <span className="text-[10px] font-mono opacity-80">({counts.single})</span>
          </button>

          <button
            onClick={() => setActiveFilter('MULTI')}
            className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
              activeFilter === 'MULTI'
                ? 'bg-[#FEE100] text-[#0B0B0D] shadow-sm font-bold'
                : 'bg-[#141417] text-slate-300 hover:text-white border border-[#2A2A32]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Multi-Leg Accas</span>
            <span className="text-[10px] font-mono opacity-80">({counts.multi})</span>
          </button>

          <button
            onClick={() => setActiveFilter('HIGH_WIN')}
            className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
              activeFilter === 'HIGH_WIN'
                ? 'bg-[#FEE100] text-[#0B0B0D] shadow-sm font-bold'
                : 'bg-[#141417] text-slate-300 hover:text-white border border-[#2A2A32]'
            }`}
          >
            <ShieldCheck className="w-3 h-3 text-[#FEE100]" />
            <span>75%+ Win Prob</span>
            <span className="text-[10px] font-mono opacity-80">({counts.highWin})</span>
          </button>

          <button
            onClick={() => setActiveFilter('HIGH_ODDS')}
            className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
              activeFilter === 'HIGH_ODDS'
                ? 'bg-[#FEE100] text-[#0B0B0D] shadow-sm font-bold'
                : 'bg-[#141417] text-slate-300 hover:text-white border border-[#2A2A32]'
            }`}
          >
            <Zap className="w-3 h-3 text-amber-400" />
            <span>High Odds (2.0x+)</span>
            <span className="text-[10px] font-mono opacity-80">({counts.highOdds})</span>
          </button>

          {counts.won > 0 && (
            <button
              onClick={() => setActiveFilter('WON')}
              className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
                activeFilter === 'WON'
                  ? 'bg-[#FEE100] text-[#0B0B0D] shadow-sm font-bold'
                  : 'bg-[#141417] text-[#FEE100] hover:text-[#FEE100] border border-[#FEE100]/30'
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-[#FEE100]" />
              <span>Won Slips ({counts.won})</span>
            </button>
          )}

          {counts.lost > 0 && (
            <button
              onClick={() => setActiveFilter('LOST')}
              className={`px-2.5 py-1 rounded-lg text-xs font-sans font-semibold transition-colors flex items-center gap-1 ${
                activeFilter === 'LOST'
                  ? 'bg-rose-500 text-white shadow-sm font-bold'
                  : 'bg-[#141417] text-rose-300 hover:text-rose-200 border border-rose-500/30'
              }`}
            >
              <XCircle className="w-3 h-3 text-rose-400" />
              <span>Lost ({counts.lost})</span>
            </button>
          )}
        </div>

        {/* Sort Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="slip-sort-select" className="text-[11px] font-mono text-slate-400 flex items-center gap-1 whitespace-nowrap">
            <ArrowUpDown className="w-3 h-3 text-[#FEE100]" /> Sort by:
          </label>
          <select
            id="slip-sort-select"
            value={activeSort}
            onChange={(e) => setActiveSort(e.target.value as SlipSortType)}
            className="bg-[#141417] border border-[#2A2A32] text-slate-200 hover:text-white text-xs font-sans font-semibold rounded-lg px-2.5 py-1 focus:outline-none focus:ring-1 focus:ring-[#FEE100] transition-colors cursor-pointer"
          >
            <option value="RANK">AI Rank (Top Recommended)</option>
            <option value="ODDS_DESC">Highest Odds (Most Multiplier)</option>
            <option value="WIN_DESC">Highest Win Probability</option>
            <option value="EV_DESC">Best EV Model Edge</option>
            <option value="ODDS_ASC">Lowest Odds (Safest)</option>
          </select>
        </div>
      </div>

      {/* Slips Grid */}
      {filteredAndSortedSlips.length === 0 ? (
        <div className="p-8 text-center rounded-xl bg-[#0B0B0D] border border-[#2A2A32] space-y-3">
          <Ticket className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm text-slate-400 font-sans">
            No slips match the current filter selection.
          </p>
          <button
            onClick={() => setActiveFilter('ALL')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#1D1D22] hover:bg-[#2A2A32] text-white border border-[#2A2A32] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#FEE100]" />
            <span>Reset to All Slips</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredAndSortedSlips.map((slip, idx) => {
            const slipKey = `${slip.rank ?? idx}-${slip.title}`;
            const isExpanded = Boolean(expandedSlipKeys[slipKey]);
            return (
            <div
              key={slipKey}
              className={`rounded-2xl bg-[#0B0B0D] border overflow-hidden flex flex-col justify-between transition-all shadow-lg ${getSlipBorder(
                slip.type
              )}`}
            >
              {/* Compact Parimatch Ticket Header */}
              <div>
                <div className="px-4 py-3 bg-[#141417] border-b border-[#2A2A32] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border shrink-0 ${
                        slip.rank === 1
                          ? 'bg-[#FEE100] text-[#0B0B0D] border-[#FEE100]'
                          : slip.rank === 2
                          ? 'bg-zinc-200/15 text-zinc-100 border-zinc-300/30'
                          : slip.rank === 3
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
                          : 'bg-[#1D1D22] text-slate-400 border-[#2A2A32]'
                      }`}
                    >
                      {slip.rank && slip.rank <= 3 ? (
                        <Trophy className={`w-3 h-3 shrink-0 ${slip.rank === 1 ? 'text-[#0B0B0D]' : 'text-amber-400'}`} />
                      ) : (
                        <Award className="w-3 h-3 text-slate-400 shrink-0" />
                      )}
                      <span>#{slip.rank || idx + 1}</span>
                    </div>

                    <div className="flex items-center gap-1.5 min-w-0">
                      {getSlipIcon(slip.type)}
                      <h3 className="font-bold text-sm text-white font-sans truncate">{slip.title}</h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderOutcomeBadge(slip.outcome_status)}
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#1D1D22] border border-[#2A2A32] text-zinc-200">
                      {slip.selections_count} {slip.selections_count === 1 ? 'Leg' : 'Legs'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 space-y-2.5">
                  {/* Compact Metadata Strip + Details Toggle */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {slip.ev_edge && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-[#FEE100]/10 text-[#FEE100] border border-[#FEE100]/25">
                          {slip.ev_edge}
                        </span>
                      )}
                      {slip.recommended_stake && (
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#141417] text-amber-300 border border-[#2A2A32]" title="Quarter-Kelly Recommended Stake">
                          {slip.recommended_stake}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleSlipDetails(slipKey)}
                      className="inline-flex items-center gap-1 text-[10px] font-mono text-[#9ca3af] hover:text-white px-2 py-0.5 rounded-md bg-[#141417] border border-[#2A2A32] transition-colors shrink-0"
                    >
                      <span>{isExpanded ? 'Hide' : 'Details'}</span>
                      <ChevronRight className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-90 text-[#FEE100]' : ''}`} />
                    </button>
                  </div>

                  {/* Expandable Rationale & Risk Info */}
                  {isExpanded && (
                    <div className="p-2.5 rounded-xl bg-[#141417] border border-[#2A2A32] space-y-2">
                      <p className="text-[11px] text-[#9ca3af] font-sans leading-relaxed">
                        {slip.description}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#2A2A32]/70">
                        <div className="flex items-center gap-1.5">
                          {slip.risk_level && (
                            <span
                              className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                                slip.risk_level === 'LOW'
                                  ? 'bg-[#FEE100]/10 text-[#FEE100] border-[#FEE100]/25'
                                  : slip.risk_level === 'BALANCED'
                                  ? 'bg-blue-500/10 text-blue-400 border-blue-500/25'
                                  : 'bg-amber-500/10 text-amber-400 border-amber-500/25'
                              }`}
                            >
                              {slip.risk_level} Risk
                            </span>
                          )}
                          {slip.is_single_match && (
                            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#3b82f6]/10 text-[#3b82f6] border border-[#3b82f6]/25">
                              Single Bet
                            </span>
                          )}
                        </div>
                        {slip.ai_score && (
                          <div className="text-[10px] font-mono text-[#9ca3af]">
                            AI Score: <strong className="text-white">{slip.ai_score}</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Tight Ticket Legs */}
                  <div className="space-y-1.5">
                    {slip.picks.map((pick, pIdx) => (
                      <div
                        key={pIdx}
                        onClick={() => pick.match_id && navigate(`/matches/${pick.match_id}`)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if ((e.key === 'Enter' || e.key === ' ') && pick.match_id) {
                            e.preventDefault();
                            navigate(`/matches/${pick.match_id}`);
                          }
                        }}
                        className="p-2.5 rounded-xl bg-[#141417] border border-[#2A2A32] hover:border-[#FEE100]/50 transition-colors flex flex-col gap-1.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <LeagueLogo league={pick.league_code || pick.league} size="xs" />
                              <span className="text-[10px] font-mono text-[#9ca3af] truncate">
                                {pick.league || pick.league_code}
                              </span>
                              <span className="text-[10px] text-zinc-600">•</span>
                              <span className="text-[10px] font-mono font-bold text-[#FEE100]">
                                {Math.round(pick.probability * 100)}%
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100 truncate mt-0.5">
                              {(() => {
                                const [home, away] = pick.fixture.includes(' vs ')
                                  ? pick.fixture.split(' vs ')
                                  : [pick.fixture, ''];
                                return (
                                  <>
                                    {home && <TeamLogo teamName={home.trim()} logoUrl={pick.home_team_logo} size="xs" />}
                                    <TeamLink teamName={home.trim()} className="truncate" />
                                    {away && (
                                      <>
                                        <span className="text-zinc-500 text-[10px] font-mono">vs</span>
                                        <TeamLogo teamName={away.trim()} logoUrl={pick.away_team_logo} size="xs" />
                                        <TeamLink teamName={away.trim()} className="truncate" />
                                      </>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                            <div className="text-[11px] font-sans font-bold text-white mt-0.5 flex items-center gap-1">
                              {pick.status === 'WON' ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#FEE100] shrink-0" />
                              ) : pick.status === 'LOST' ? (
                                <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3 text-[#FEE100] shrink-0" />
                              )}
                              <span className="truncate">{pick.pick}</span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs font-mono font-extrabold text-[#FEE100] bg-[#0B0B0D] px-2.5 py-1.5 rounded-lg border border-[#FEE100]/25">
                              @{pick.odds.toFixed(2)}
                            </div>
                          </div>
                        </div>

                        {/* Compact Projected Stats Bar (only when expanded or single-leg) */}
                        {pick.projected_stats && (isExpanded || slip.picks.length === 1) && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#2A2A32]/60 text-[10px] font-mono">
                            {pick.projected_stats.corners_total !== undefined && (
                              <div className="flex items-center gap-1 bg-[#0B0B0D] px-1.5 py-0.5 rounded border border-[#2A2A32] text-[#3b82f6]">
                                <Flag className="w-2.5 h-2.5 text-[#3b82f6]" />
                                <span>~{pick.projected_stats.corners_total} Corn</span>
                              </div>
                            )}
                            {pick.projected_stats.cards_total !== undefined && (
                              <div className="flex items-center gap-1 bg-[#0B0B0D] px-1.5 py-0.5 rounded border border-[#2A2A32] text-amber-300">
                                <span className="w-2 h-2.5 bg-amber-400 rounded-[1px] inline-block" />
                                <span>~{pick.projected_stats.cards_total} Cards</span>
                              </div>
                            )}
                            {pick.projected_stats.shots_on_target !== undefined && (
                              <div className="flex items-center gap-1 bg-[#0B0B0D] px-1.5 py-0.5 rounded border border-[#2A2A32] text-cyan-300">
                                <Target className="w-2.5 h-2.5 text-cyan-400" />
                                <span>~{pick.projected_stats.shots_on_target} SoT</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Perforated Ticket Footer */}
              <div className="px-4 py-3 bg-[#141417] border-t border-dashed border-[#3A3A45] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] text-[#9ca3af] font-mono uppercase tracking-wider">
                      {slip.is_single_match ? 'Single Odds' : 'Total Odds'}
                    </div>
                    <div className="text-xl font-black font-mono text-[#FEE100] leading-tight">
                      {slip.total_odds.toFixed(2)}x
                    </div>
                  </div>

                  <div className="flex-1 max-w-[130px] text-right space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#9ca3af]">Win %</span>
                      <span className="font-bold text-white">{slip.win_probability}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#0B0B0D] overflow-hidden border border-[#2A2A32]">
                      <div
                        className="h-full bg-[#FEE100] rounded-full"
                        style={{ width: `${Math.min(100, Math.max(4, slip.win_probability))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setSelectedSlipForShare(slip)}
                  className="w-full py-2 px-3 rounded-xl text-xs font-sans font-bold bg-[#1D1D22] hover:bg-[#FEE100] text-zinc-100 hover:text-[#0B0B0D] border border-[#2A2A32] hover:border-[#FEE100] transition-all flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share &amp; Copy Image</span>
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Share Slip Modal */}
      <ShareSlipModal
        isOpen={Boolean(selectedSlipForShare)}
        onClose={() => setSelectedSlipForShare(null)}
        slip={selectedSlipForShare}
        dateStr={dateStr}
        timeZone={timeZone}
      />
    </div>
  );
};
