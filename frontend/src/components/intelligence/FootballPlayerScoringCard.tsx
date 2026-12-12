import React from 'react';
import { Check, Flame, Plus, Target } from 'lucide-react';
import { FootballMatchContextResponse } from '../../api/types';
import { useSlipBuilder } from '../../context/SlipBuilderContext';

interface FootballPlayerScoringCardProps {
  playerScoring?: FootballMatchContextResponse['player_scoring'];
  matchId: number;
  fixture: string;
  league: string;
  kickoffUtc?: string;
}

export const FootballPlayerScoringCard: React.FC<FootballPlayerScoringCardProps> = ({
  playerScoring,
  matchId,
  fixture,
  league,
  kickoffUtc,
}) => {
  const { toggleLeg, hasLeg } = useSlipBuilder();
  if (!playerScoring || !playerScoring.players?.length) return null;

  const { team_xg, top_picks, players, methodology } = playerScoring;

  const renderSlipBtn = (key: string, market: string, pick: string, prob: number, odds: number) => {
    const legId = `fb-ps-${matchId}-${key}`;
    const added = hasLeg(legId);
    return (
      <button
        type="button"
        onClick={() =>
          toggleLeg({
            id: legId,
            sport: 'football',
            match_id: matchId,
            fixture,
            league,
            market,
            pick,
            odds,
            probability: prob / 100,
            ev_edge: `${prob}% xG Model`,
            kickoff_utc: kickoffUtc || new Date().toISOString(),
          })
        }
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
          added
            ? 'bg-[#C2FF38]/20 text-[#C2FF38] border-[#C2FF38]/40'
            : 'bg-[#161b28] text-slate-300 border-[#2A2A32] hover:text-white'
        }`}
      >
        {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
        <span>{added ? 'In Slip' : 'Slip'}</span>
      </button>
    );
  };

  return (
    <section className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-[#C2FF38]" />
          <h3 className="text-sm font-bold text-white">
            Goalscorer (Anytime · First Goal · 2+ Goals) &amp; Expected Goals (xG)
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400">{methodology}</span>
      </div>

      {/* Team Expected Goals (xG) Header */}
      <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
        <div>
          <div className="text-[10px] uppercase text-slate-400 font-mono">{team_xg.home_team}</div>
          <div className="text-base font-bold text-[#C2FF38] font-mono">{team_xg.home_xg.toFixed(2)} xG</div>
        </div>
        <div className="text-center">
          <div className="text-[10px] uppercase text-slate-400 font-mono">Combined Match xG</div>
          <div className="text-base font-bold text-white font-mono">{team_xg.total_xg.toFixed(2)} Goals</div>
        </div>
        <div className="sm:text-right">
          <div className="text-[10px] uppercase text-slate-400 font-mono">{team_xg.away_team}</div>
          <div className="text-base font-bold text-sky-300 font-mono">{team_xg.away_xg.toFixed(2)} xG</div>
        </div>
      </div>

      {/* Top 3 Recommended Goalscorers */}
      {top_picks && top_picks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {top_picks.map((tp, idx) => (
            <div
              key={`${tp.player}-${idx}`}
              className="rounded-xl border border-[#C2FF38]/35 bg-[#0e1916] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white truncate">{tp.player}</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#C2FF38]/20 text-[#C2FF38] shrink-0">
                  {tp.verdict}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono">
                {tp.team} · {tp.role} · <span className="text-sky-300">{tp.expected_xg} xG</span> · {tp.expected_shots} Shots
              </div>
              <div className="text-[10px] text-slate-400">{tp.reason}</div>
              <div className="flex items-center justify-between pt-1 border-t border-[#1e2c26]">
                <span className="text-xs font-mono">
                  <strong className="text-[#C2FF38]">{tp.anytime_prob}%</strong> Anytime{' '}
                  <span className="text-amber-300">@{tp.anytime_odds.toFixed(2)}</span>
                </span>
                {renderSlipBtn(`top-${idx}`, 'Anytime Goalscorer', `${tp.player} (Anytime)`, tp.anytime_prob, tp.anytime_odds)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Player xG & Scoring Table */}
      <div className="overflow-x-auto rounded-xl border border-[#2A2A32] bg-[#111520]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#2A2A32] text-[10px] uppercase text-slate-400 bg-[#0d111a]">
              <th className="py-2 px-3">Player</th>
              <th className="py-2 px-2">Club</th>
              <th className="py-2 px-2 text-right">xG</th>
              <th className="py-2 px-2 text-right">Shots (SOT)</th>
              <th className="py-2 px-2 text-right">Anytime</th>
              <th className="py-2 px-2 text-right">First Goal</th>
              <th className="py-2 px-2 text-right">2+ Goals</th>
              <th className="py-2 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1d2230]">
            {players.map((pl, idx) => (
              <tr key={`${pl.player}-row-${idx}`} className="hover:bg-[#171c2b]">
                <td className="py-2 px-3 font-semibold text-white">
                  <div className="flex items-center gap-1.5">
                    {pl.verdict === 'Top Scorer Pick' && <Flame className="w-3 h-3 text-[#C2FF38] shrink-0" />}
                    <span>{pl.player}</span>
                  </div>
                  <div className="text-[10px] text-slate-500 font-normal">{pl.role}</div>
                </td>
                <td className="py-2 px-2 text-slate-300">{pl.team}</td>
                <td className="py-2 px-2 text-right font-mono text-[#C2FF38] font-bold">{pl.expected_xg.toFixed(2)}</td>
                <td className="py-2 px-2 text-right font-mono text-slate-300">
                  {pl.expected_shots} ({pl.expected_sot})
                </td>
                <td className="py-2 px-2 text-right font-mono">
                  <span className="text-[#C2FF38] font-bold">{pl.anytime_prob}%</span>{' '}
                  <span className="text-amber-300">@{pl.anytime_odds.toFixed(2)}</span>
                </td>
                <td className="py-2 px-2 text-right font-mono text-slate-300">
                  {pl.first_goal_prob}% <span className="text-amber-300">@{pl.first_goal_odds.toFixed(2)}</span>
                </td>
                <td className="py-2 px-2 text-right font-mono text-slate-400">
                  {pl.brace_prob}% <span className="text-amber-300">@{pl.brace_odds.toFixed(2)}</span>
                </td>
                <td className="py-2 px-3 text-right">
                  {renderSlipBtn(`row-${idx}`, 'Anytime Goalscorer', `${pl.player} (Anytime)`, pl.anytime_prob, pl.anytime_odds)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
