import React, { useState } from 'react';
import { Layers, ShieldCheck } from 'lucide-react';
import { DerivedMarketsSection } from '../../api/types';
import { formatProbability, formatDecimalOdds } from '../../lib/utils';
import { TeamLogo } from '../common/TeamLogo';

export interface DerivedMarketsCardProps {
  markets: DerivedMarketsSection;
  homeTeamName?: string;
  awayTeamName?: string;
}

export const DerivedMarketsCard: React.FC<DerivedMarketsCardProps> = ({
  markets,
  homeTeamName = 'Home',
  awayTeamName = 'Away',
}) => {
  const [activeTab, setActiveTab] = useState<'double_chance' | 'totals' | 'btts' | 'team_totals' | 'asian_handicap'>('double_chance');

  const dc = markets.double_chance || {};
  const totals = markets.totals || {};
  const btts = markets.btts || {};
  const teamTotals = markets.team_totals || {};
  const asianHandicap = markets.asian_handicap || {};

  return (
    <section aria-labelledby="derived-markets-heading" className="rounded-xl border border-[#2A2A32] bg-[#141417] p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded bg-[#3b82f6]/10 border border-[#3b82f6]/20 text-[#3b82f6]">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h2 id="derived-markets-heading" className="font-semibold text-sm text-slate-100">Derived Outcome Probabilities</h2>
            <span className="text-[11px] font-mono text-slate-400">Analytical projections directly from backend engine</span>
          </div>
        </div>

        {/* Parimatch Sub-Tab Selection */}
        <div className="flex flex-wrap rounded-xl bg-[#0B101C] p-1 border border-[#2A2A32] text-xs font-mono gap-1">
          {(
            [
              ['double_chance', 'Double Chance'],
              ['totals', 'Totals'],
              ['btts', 'BTTS'],
              ['team_totals', 'Team Totals'],
              ['asian_handicap', 'Asian Handicap'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === key
                  ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                  : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Double Chance */}
      {activeTab === 'double_chance' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              ['1X (Home Win or Draw)', dc['1x']],
              ['X2 (Draw or Away Win)', dc['x2']],
              ['12 (Any Team Wins)', dc['12']],
            ] as const
          ).map(([label, prob]) => (
            <div
              key={label}
              className="p-4 rounded-xl bg-[#0B101C]/80 hover:bg-[#1D1D22]/60 border border-[#2A2A32] hover:border-[#C2FF38]/40 text-center flex flex-col justify-between transition-all"
            >
              <div>
                <span className="text-[11px] font-mono font-semibold text-[#9ca3af] uppercase tracking-wide block">
                  {label}
                </span>
                <div className="text-2xl font-mono font-bold text-white mt-1.5">
                  {formatProbability(prob)}
                </div>
                <div className="mt-2 inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#C2FF38]/10 border border-[#C2FF38]/30">
                  <span className="text-[10px] font-mono text-[#9ca3af]">ODDS</span>
                  <span className="text-xs font-mono font-bold text-[#C2FF38]">
                    {formatDecimalOdds(prob, true)}
                  </span>
                </div>
              </div>
              <span className="text-[10px] text-[#9ca3af] font-sans mt-2.5 pt-2 border-t border-[#2A2A32]/70 block">
                Bet × {formatDecimalOdds(prob, true)} payout
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Over / Under Totals */}
      {activeTab === 'totals' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {['0_5', '1_5', '2_5', '3_5'].map((thresh) => {
            const overKey = `over_${thresh}`;
            const underKey = `under_${thresh}`;
            const displayLabel = thresh.replace('_', '.');
            const overVal = totals[overKey];
            const underVal = totals[underKey];

            return (
              <div key={thresh} className="p-3 rounded-lg bg-[#141417] border border-[#2A2A32] space-y-2">
                <span className="text-[11px] font-mono font-semibold text-[#3b82f6] block text-center pb-1 border-b border-[#2A2A32]">
                  Total {displayLabel} Goals
                </span>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-slate-400">Over:</span>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-100 font-bold">{formatProbability(overVal)}</span>
                      <span className="text-[10px] text-[#C2FF38] font-mono bg-[#0B101C] px-1 py-0.2 rounded border border-[#2A2A32]">
                        {formatDecimalOdds(overVal, true)}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-slate-400">Under:</span>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-300">{formatProbability(underVal)}</span>
                      <span className="text-[10px] text-[#C2FF38] font-mono bg-[#0B101C] px-1 py-0.2 rounded border border-[#2A2A32]">
                        {formatDecimalOdds(underVal, true)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 3: BTTS */}
      {activeTab === 'btts' && (
        <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
          <div className="p-4 rounded-lg bg-[#141417] border border-[#2A2A32] text-center">
            <span className="text-xs font-mono font-semibold text-slate-300 block">Both Teams To Score: YES</span>
            <div className="text-2xl font-mono font-bold text-[#C2FF38] mt-1">
              {formatProbability(btts.yes)}
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30">
                {formatDecimalOdds(btts.yes, true)}
              </span>
              <span className="text-[10px] font-mono text-slate-400">Odds</span>
            </div>
            <span className="text-[10px] text-slate-500 font-sans mt-2 block">
              Bet x {formatDecimalOdds(btts.yes, true)} payout
            </span>
          </div>

          <div className="p-4 rounded-lg bg-[#141417] border border-[#2A2A32] text-center">
            <span className="text-xs font-mono font-semibold text-slate-300 block">Both Teams To Score: NO</span>
            <div className="text-2xl font-mono font-bold text-slate-200 mt-1">
              {formatProbability(btts.no)}
            </div>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#1D1D22] text-slate-200 border border-[#2A2A32]">
                {formatDecimalOdds(btts.no, true)}
              </span>
              <span className="text-[10px] font-mono text-slate-400">Odds</span>
            </div>
            <span className="text-[10px] text-slate-500 font-sans mt-2 block">
              Bet x {formatDecimalOdds(btts.no, true)} payout
            </span>
          </div>
        </div>
      )}

      {/* Tab 4: Team Totals */}
      {activeTab === 'team_totals' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-lg bg-[#141417] border border-[#2A2A32] space-y-2">
            <div className="flex items-center gap-2 mb-1">
              <TeamLogo teamName={homeTeamName} size="xs" />
              <span className="text-xs font-mono font-semibold text-blue-400 truncate" title={homeTeamName}>
                {homeTeamName} Individual Totals
              </span>
            </div>
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between py-0.5 border-b border-[#2A2A32]">
                <span className="text-slate-400">Over 0.5:</span>
                <span className="text-slate-200 font-bold">{formatProbability(teamTotals.home?.over_0_5)}</span>
              </div>
              <div className="flex justify-between py-0.5 border-b border-[#2A2A32]">
                <span className="text-slate-400">Over 1.5:</span>
                <span className="text-slate-200">{formatProbability(teamTotals.home?.over_1_5)}</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span className="text-slate-400">Over 2.5:</span>
                <span className="text-slate-200">{formatProbability(teamTotals.home?.over_2_5)}</span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#141417] border border-[#2A2A32] space-y-2">
            <div className="flex items-center gap-2 mb-1">
              <TeamLogo teamName={awayTeamName} size="xs" />
              <span className="text-xs font-mono font-semibold text-[#C2FF38] truncate" title={awayTeamName}>
                {awayTeamName} Individual Totals
              </span>
            </div>
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between py-0.5 border-b border-[#2A2A32]">
                <span className="text-slate-400">Over 0.5:</span>
                <span className="text-slate-200 font-bold">{formatProbability(teamTotals.away?.over_0_5)}</span>
              </div>
              <div className="flex justify-between py-0.5 border-b border-[#2A2A32]">
                <span className="text-slate-400">Over 1.5:</span>
                <span className="text-slate-200">{formatProbability(teamTotals.away?.over_1_5)}</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span className="text-slate-400">Over 2.5:</span>
                <span className="text-slate-200">{formatProbability(teamTotals.away?.over_2_5)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Asian Handicap */}
      {activeTab === 'asian_handicap' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              ['line_m1_5', '-1.5', '+1.5'],
              ['line_m0_5', '-0.5', '+0.5'],
              ['line_0_5', '+0.5', '-0.5'],
              ['line_1_5', '+1.5', '-1.5'],
            ] as const
          ).map(([key, homeLine, awayLine]) => {
            const pHome = asianHandicap.home?.[key];
            const pAway = asianHandicap.away?.[key];
            return (
              <div key={key} className="p-3.5 rounded-xl bg-[#0B101C]/80 border border-[#2A2A32] space-y-2.5">
                <div className="text-[11px] font-mono font-bold text-[#C2FF38] text-center pb-1.5 border-b border-[#2A2A32]">
                  AH {homeLine} / {awayLine}
                </div>
                <div className="space-y-1.5 text-xs font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9ca3af] truncate">{homeTeamName} ({homeLine})</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-white font-bold">{formatProbability(pHome)}</span>
                      <span className="text-[10px] text-[#C2FF38] bg-[#141417] px-1.5 py-0.5 rounded border border-[#2A2A32]">
                        {formatDecimalOdds(pHome, true)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9ca3af] truncate">{awayTeamName} ({awayLine})</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-white font-bold">{formatProbability(pAway)}</span>
                      <span className="text-[10px] text-[#C2FF38] bg-[#141417] px-1.5 py-0.5 rounded border border-[#2A2A32]">
                        {formatDecimalOdds(pAway, true)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="pt-2 border-t border-[#2A2A32] flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
        <span>Values are projected strictly from bivariate Poisson model convolution. No client-side recalculation.</span>
      </div>
    </section>
  );
};
