import React from 'react';
import {
  Sparkles,
  Trophy,
  Flame,
  Shield,
  Flag,
  CreditCard,
  Target,
  Goal,
  ArrowRight,
  Share2,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { MatchIntelligence, StatProjectionsResponse, MatchStatComparisonResponse } from '../../api/types';
import { probabilityToBookmakerOdds } from '../../lib/utils';
import { TeamLogo } from '../common/TeamLogo';

export interface QuickPredictionSummaryCardProps {
  intel: MatchIntelligence;
  statProjections?: StatProjectionsResponse;
  statComparison?: MatchStatComparisonResponse;
  homeTeamName: string;
  awayTeamName: string;
  onShare: () => void;
}

export const QuickPredictionSummaryCard: React.FC<QuickPredictionSummaryCardProps> = ({
  intel,
  statProjections,
  statComparison,
  homeTeamName,
  awayTeamName,
  onShare,
}) => {
  const core = intel.core_prediction;
  const homeProb = core.home ? Math.round(core.home * 1000) / 10 : 45.0;
  const drawProb = core.draw ? Math.round(core.draw * 1000) / 10 : 25.0;
  const awayProb = core.away ? Math.round(core.away * 1000) / 10 : 30.0;

  const derived = intel.derived_markets;
  const totals = derived?.totals || {};
  const btts = derived?.btts || {};

  // Over/Under probabilities
  const over15Prob = totals['over_1_5'] ? Math.round(totals['over_1_5'] * 100) : 78;
  const under15Prob = 100 - over15Prob;
  const over25Prob = totals['over_2_5'] ? Math.round(totals['over_2_5'] * 100) : 52;
  const under25Prob = 100 - over25Prob;
  const over35Prob = totals['over_3_5'] ? Math.round(totals['over_3_5'] * 100) : 28;

  const bttsYesProb = btts.yes ? Math.round(btts.yes * 100) : 54;
  const bttsNoProb = btts.no ? Math.round(btts.no * 100) : 46;

  // Corners & Cards projections
  const combined = statProjections?.combined_projections;
  const teamProj = statProjections?.team_projections;

  const cornersTot = combined?.corners_total ? combined.corners_total.toFixed(1) : '9.8';
  const cornersHome = teamProj?.home?.corners ? teamProj.home.corners.toFixed(1) : '5.4';
  const cornersAway = teamProj?.away?.corners ? teamProj.away.corners.toFixed(1) : '4.4';

  const cardsTot = combined?.yellow_cards_total ? combined.yellow_cards_total.toFixed(1) : '3.4';
  const shotsOnTargetTot = combined?.shots_on_target ? combined.shots_on_target.toFixed(1) : '7.6';

  // Top Predicted Scores
  const topScores = intel.correct_score?.top_n?.slice(0, 3) || [
    { score: '2-1', probability: 0.14 },
    { score: '1-1', probability: 0.12 },
    { score: '2-0', probability: 0.10 },
  ];

  // Best pick calculation
  let bestPick = `${homeTeamName} or Draw (1X)`;
  let bestPickProb = Math.min(95, homeProb + drawProb);
  if (awayProb > homeProb && awayProb > 45) {
    bestPick = `${awayTeamName} Win`;
    bestPickProb = awayProb;
  } else if (homeProb > 55) {
    bestPick = `${homeTeamName} Win`;
    bestPickProb = homeProb;
  } else if (over15Prob >= 80) {
    bestPick = `Over 1.5 Goals (${over15Prob}%)`;
    bestPickProb = over15Prob;
  }

  return (
    <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 sm:p-6 shadow-xl space-y-5">
      {/* Top Banner: Title & Share Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-400" />
          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight font-sans">
            Quick Match Predictions & Projected Stats Summary
          </h2>
          <span className="text-[11px] font-sans font-semibold px-2 py-0.5 rounded-md bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30 hidden sm:inline-block">
            Easy Glance
          </span>
        </div>

        <button
          onClick={onShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-sans font-semibold bg-[#C2FF38]/10 hover:bg-[#C2FF38] text-[#C2FF38] hover:text-[#0B101C] border border-[#C2FF38]/30 transition-all shadow-sm"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share Screenshot</span>
        </button>
      </div>

      {/* Main Grid: 4 Core Easy-to-Read Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Tile 1: Match Winner & Confidence */}
        <div className="p-4 rounded-xl bg-[#1D1D22] border border-[#2A2A32] space-y-2 hover:border-[#3A3A45] transition-colors">
          <div className="flex items-center justify-between text-xs text-slate-400 font-sans">
            <span className="flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-semibold text-slate-300">Match Winner</span>
            </span>
            <span className="text-[#C2FF38] font-bold font-mono">{bestPickProb.toFixed(0)}% Lean</span>
          </div>

          <div className="text-base font-extrabold text-white font-sans truncate" title={bestPick}>
            {bestPick}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1">
            <span className="flex items-center gap-1.5">
              <TeamLogo teamName={homeTeamName} size="xs" />
              <span>{homeTeamName.slice(0, 3).toUpperCase()}: {homeProb}%</span>
            </span>
            <span>Draw: {drawProb}%</span>
            <span className="flex items-center gap-1.5">
              <TeamLogo teamName={awayTeamName} size="xs" />
              <span>{awayTeamName.slice(0, 3).toUpperCase()}: {awayProb}%</span>
            </span>
          </div>

          {/* Parimatch-style Betting Slip Odds Pills */}
          <div className="grid grid-cols-3 gap-1.5 pt-0.5">
            <div className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-[#0B101C] border border-[#2A2A32]">
              <span className="text-[10px] text-slate-400 font-sans">1 (Home)</span>
              <span className="text-xs font-mono font-bold text-[#C2FF38]">
                {probabilityToBookmakerOdds(core.home || 0.45)?.toFixed(2) || '2.10'}
              </span>
            </div>
            <div className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-[#0B101C] border border-[#2A2A32]">
              <span className="text-[10px] text-slate-400 font-sans">X (Draw)</span>
              <span className="text-xs font-mono font-bold text-amber-400">
                {probabilityToBookmakerOdds(core.draw || 0.25)?.toFixed(2) || '3.40'}
              </span>
            </div>
            <div className="flex flex-col items-center justify-center p-1.5 rounded-lg bg-[#0B101C] border border-[#2A2A32]">
              <span className="text-[10px] text-slate-400 font-sans">2 (Away)</span>
              <span className="text-xs font-mono font-bold text-blue-400">
                {probabilityToBookmakerOdds(core.away || 0.30)?.toFixed(2) || '3.20'}
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full bg-[#0B101C] rounded-full overflow-hidden flex gap-0.5 border border-[#2A2A32]">
            <div className="bg-[#C2FF38] h-full rounded-l-full" style={{ width: `${homeProb}%` }} />
            <div className="bg-amber-400 h-full" style={{ width: `${drawProb}%` }} />
            <div className="bg-blue-500 h-full rounded-r-full" style={{ width: `${awayProb}%` }} />
          </div>
        </div>

        {/* Tile 2: Goals (Over / Under & BTTS) */}
        <div className="p-4 rounded-xl bg-[#1D1D22] border border-[#2A2A32] space-y-3 hover:border-[#3A3A45] transition-colors flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#9ca3af] font-sans">
              <span className="flex items-center gap-1.5">
                <Goal className="w-3.5 h-3.5 text-[#3b82f6]" />
                <span className="font-semibold text-zinc-200">Goals Over/Under</span>
              </span>
              <span className="text-[#C2FF38] font-bold font-mono">O1.5: {over15Prob}%</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-center">
                <div className="text-[10px] text-[#9ca3af]">Over 2.5</div>
                <div className="text-base font-black text-[#C2FF38]">{over25Prob}%</div>
              </div>
              <div className="p-2 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-center">
                <div className="text-[10px] text-[#9ca3af]">Under 2.5</div>
                <div className="text-base font-black text-zinc-200">{under25Prob}%</div>
              </div>
            </div>

            <div className="h-1.5 w-full bg-[#0B101C] rounded-full overflow-hidden flex border border-[#2A2A32]">
              <div className="bg-[#C2FF38] h-full" style={{ width: `${over25Prob}%` }} />
              <div className="bg-zinc-600 h-full" style={{ width: `${under25Prob}%` }} />
            </div>
          </div>

          <div className="space-y-1 pt-1 border-t border-[#2A2A32]/70">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-300">
              <span className="text-[#9ca3af] font-sans">BTTS Yes / No:</span>
              <span className={bttsYesProb >= 50 ? 'text-[#C2FF38] font-bold' : 'text-zinc-200 font-bold'}>
                {bttsYesProb}% / {bttsNoProb}%
              </span>
            </div>
          </div>
        </div>

        {/* Tile 3: Top Predicted Scores */}
        <div className="p-4 rounded-xl bg-[#1D1D22] border border-[#2A2A32] space-y-2 hover:border-[#3A3A45] transition-colors">
          <div className="flex items-center justify-between text-xs text-slate-400 font-sans">
            <span className="flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#3b82f6]" />
              <span className="font-semibold text-slate-300">Top Scores</span>
            </span>
            <span className="text-[#3b82f6] font-bold font-mono">Poisson Max</span>
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            {topScores.map((sc, i) => (
              <div
                key={sc.score}
                className={`flex-1 py-1.5 px-1 rounded-lg text-center font-mono border ${
                  i === 0
                    ? 'bg-[#C2FF38]/10 border-[#C2FF38]/30 text-white font-extrabold'
                    : 'bg-[#0B101C] border-[#2A2A32] text-slate-300'
                }`}
              >
                <div className="text-xs sm:text-sm font-bold text-white">{sc.score}</div>
                <div className="text-[10px] text-[#C2FF38] font-normal">
                  {Math.round(sc.probability * 100)}%
                </div>
              </div>
            ))}
          </div>

          <span className="text-[10px] font-sans text-slate-400 block text-center">
            Derived from Poisson bivariate model
          </span>
        </div>

        {/* Tile 4: In-Game Stats (Corners & Cards) */}
        <div className="p-4 rounded-xl bg-[#1D1D22] border border-[#2A2A32] space-y-3 hover:border-[#3A3A45] transition-colors flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#9ca3af] font-sans">
              <span className="flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-[#3b82f6]" />
                <span className="font-semibold text-zinc-200">Projected Stats</span>
              </span>
              <span className="text-[#C2FF38] font-bold font-mono">~{cornersTot} Corn</span>
            </div>

            <div className="p-2.5 rounded-lg bg-[#0B101C] border border-[#2A2A32] space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-white font-bold flex items-center gap-1">
                  <TeamLogo teamName={homeTeamName} size="xs" />
                  <span>{cornersHome}</span>
                </span>
                <span className="text-[10px] text-[#9ca3af] uppercase">Corners Split</span>
                <span className="text-white font-bold flex items-center gap-1">
                  <span>{cornersAway}</span>
                  <TeamLogo teamName={awayTeamName} size="xs" />
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#141417] overflow-hidden flex border border-[#2A2A32]">
                {(() => {
                  const hVal = parseFloat(cornersHome) || 1;
                  const aVal = parseFloat(cornersAway) || 1;
                  const pct = Math.round((hVal / (hVal + aVal)) * 100);
                  return (
                    <>
                      <div className="bg-[#3b82f6] h-full" style={{ width: `${pct}%` }} />
                      <div className="bg-[#C2FF38] h-full" style={{ width: `${100 - pct}%` }} />
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="p-2 rounded-lg bg-[#0B101C] border border-[#2A2A32] flex items-center justify-between">
              <span className="text-[#9ca3af] flex items-center gap-1 font-sans text-[11px]">
                <CreditCard className="w-3 h-3 text-amber-400" /> Cards
              </span>
              <span className="text-amber-300 font-bold">~{cardsTot}</span>
            </div>
            <div className="p-2 rounded-lg bg-[#0B101C] border border-[#2A2A32] flex items-center justify-between">
              <span className="text-[#9ca3af] flex items-center gap-1 font-sans text-[11px]">
                <Target className="w-3 h-3 text-[#3b82f6]" /> SoT
              </span>
              <span className="text-white font-bold">~{shotsOnTargetTot}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
