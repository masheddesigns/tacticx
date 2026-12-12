import React from 'react';
import { AlertTriangle, Check, Plus, ShieldAlert } from 'lucide-react';
import { FootballCardAnalytics } from '../../api/types';
import { useSlipBuilder } from '../../context/SlipBuilderContext';

interface FootballCardsAnalyticsCardProps {
  cardAnalytics?: FootballCardAnalytics;
  matchId: number;
  fixture: string;
  league: string;
  kickoffUtc?: string;
}

export const FootballCardsAnalyticsCard: React.FC<FootballCardsAnalyticsCardProps> = ({
  cardAnalytics,
  matchId,
  fixture,
  league,
  kickoffUtc,
}) => {
  const { toggleLeg, hasLeg } = useSlipBuilder();
  if (!cardAnalytics) return null;

  const {
    methodology,
    summary,
    total_cards_ladder,
    cards_recommendation,
    red_card_market,
    team_most_cards,
    top_booking_picks,
    possible_bookings,
  } = cardAnalytics;

  const renderSlipBtn = (key: string, market: string, pick: string, prob: number, odds: number) => {
    const legId = `fb-card-${matchId}-${key}`;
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
            ev_edge: `${prob}% Cards Model`,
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
          <ShieldAlert className="w-4 h-4 text-amber-300" />
          <h3 className="text-sm font-bold text-white">
            Yellow Cards · Red Card (Yes/No) · Player To Be Booked
          </h3>
        </div>
        <span className="text-[10px] font-mono text-slate-400">{methodology}</span>
      </div>

      {/* Discipline Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3">
          <div className="text-[10px] uppercase text-slate-400 font-mono">Projected Yellows</div>
          <div className="text-base font-bold text-amber-300 font-mono">{summary.total_yellow_xg}</div>
          <div className="text-[10px] text-slate-500 font-mono">
            {summary.home_team}: {summary.home_yellow_xg} · {summary.away_team}: {summary.away_yellow_xg}
          </div>
        </div>
        <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3">
          <div className="text-[10px] uppercase text-slate-400 font-mono">Red Card Risk</div>
          <div className="text-base font-bold text-rose-400 font-mono">{red_card_market.yes_prob}%</div>
          <div className="text-[10px] text-slate-500 font-mono">
            λ={summary.total_red_xg} · Yes @{red_card_market.yes_odds.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3">
          <div className="text-[10px] uppercase text-slate-400 font-mono">Booking Points</div>
          <div className="text-base font-bold text-[#C2FF38] font-mono">{summary.booking_points} pts</div>
          <div className="text-[10px] text-slate-500 font-mono">10/Yellow · 25/Red</div>
        </div>
        <div className="rounded-xl border border-[#C2FF38]/35 bg-[#0e1916] p-3 space-y-1">
          <div className="text-[10px] uppercase text-[#C2FF38] font-bold font-mono">
            Best Card Pick ({cards_recommendation.confidence})
          </div>
          <div className="text-xs font-bold text-white">{cards_recommendation.pick}</div>
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11px] font-mono text-amber-300">
              {cards_recommendation.prob}% @{cards_recommendation.odds.toFixed(2)}
            </span>
            {renderSlipBtn('rec-cards', 'Total Cards', cards_recommendation.pick, cards_recommendation.prob, cards_recommendation.odds)}
          </div>
        </div>
      </div>

      {/* Card Markets: Ladder + Red Card + Team Most Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Total Cards Ladder */}
        <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3.5 space-y-2">
          <div className="text-xs font-bold text-white">Total Yellow Cards · Over / Under</div>
          <div className="space-y-1.5">
            {total_cards_ladder.map((ln) => (
              <div
                key={ln.line}
                className="grid grid-cols-12 items-center gap-1 rounded-lg bg-[#161b28] border border-[#2A2A32] px-2 py-1.5 text-[10px] font-mono"
              >
                <span className="col-span-2 font-bold text-slate-200">{ln.line}</span>
                <div className="col-span-5 flex items-center justify-between gap-1">
                  <span className="text-[#C2FF38]">O {ln.over_prob}%</span>
                  {renderSlipBtn(`tot-o-${ln.line}`, 'Total Cards', `Over ${ln.line} Cards`, ln.over_prob, ln.over_odds)}
                </div>
                <div className="col-span-5 flex items-center justify-between gap-1">
                  <span className="text-sky-300">U {ln.under_prob}%</span>
                  {renderSlipBtn(`tot-u-${ln.line}`, 'Total Cards', `Under ${ln.line} Cards`, ln.under_prob, ln.under_odds)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Red Card Shown */}
        <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3.5 space-y-2.5 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              Red Card Shown in Match
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#161b28] border border-[#2A2A32] p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-rose-300">Red Card: Yes</div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <strong className="text-white">{red_card_market.yes_prob}%</strong>
                  <span className="text-amber-300">@{red_card_market.yes_odds.toFixed(2)}</span>
                </div>
                {renderSlipBtn('red-yes', 'Red Card in Match', 'Red Card: Yes', red_card_market.yes_prob, red_card_market.yes_odds)}
              </div>
              <div className="rounded-lg bg-[#161b28] border border-[#2A2A32] p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-300">Red Card: No</div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <strong className="text-[#C2FF38]">{red_card_market.no_prob}%</strong>
                  <span className="text-amber-300">@{red_card_market.no_odds.toFixed(2)}</span>
                </div>
                {renderSlipBtn('red-no', 'Red Card in Match', 'Red Card: No', red_card_market.no_prob, red_card_market.no_odds)}
              </div>
            </div>
          </div>
          <div className="text-[11px] text-slate-400 bg-[#141925] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
            <strong className="text-[#C2FF38]">Pick: {red_card_market.recommendation.pick}</strong> — {red_card_market.recommendation.reason}
          </div>
        </div>

        {/* Team Most Cards */}
        <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-3.5 space-y-2.5 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="text-xs font-bold text-white">Team Most Cards</div>
            <div className="space-y-1.5 text-[11px] font-mono">
              <div className="flex items-center justify-between rounded-lg bg-[#161b28] border border-[#2A2A32] px-2.5 py-1.5">
                <span className="text-slate-200 truncate">{summary.home_team}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[#C2FF38]">{team_most_cards.home_prob}% @{team_most_cards.home_odds.toFixed(2)}</span>
                  {renderSlipBtn('mc-home', 'Team Most Cards', `${summary.home_team} Most Cards`, team_most_cards.home_prob, team_most_cards.home_odds)}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#161b28] border border-[#2A2A32] px-2.5 py-1.5">
                <span className="text-slate-400">Tie (Equal Cards)</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-300">{team_most_cards.tie_prob}% @{team_most_cards.tie_odds.toFixed(2)}</span>
                  {renderSlipBtn('mc-tie', 'Team Most Cards', 'Most Cards: Tie', team_most_cards.tie_prob, team_most_cards.tie_odds)}
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#161b28] border border-[#2A2A32] px-2.5 py-1.5">
                <span className="text-slate-200 truncate">{summary.away_team}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sky-300">{team_most_cards.away_prob}% @{team_most_cards.away_odds.toFixed(2)}</span>
                  {renderSlipBtn('mc-away', 'Team Most Cards', `${summary.away_team} Most Cards`, team_most_cards.away_prob, team_most_cards.away_odds)}
                </div>
              </div>
            </div>
          </div>
          <div className="text-[11px] text-slate-400 bg-[#141925] rounded-lg px-2.5 py-1.5 border border-[#222b3d]">
            <strong className="text-[#C2FF38]">Pick: {team_most_cards.recommendation.pick}</strong> — {team_most_cards.recommendation.reason}
          </div>
        </div>
      </div>

      {/* Possible Player Bookings */}
      {possible_bookings.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-[#2A2A32]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-300">
              Possible Player Bookings (To Be Shown a Yellow / Red Card)
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              Top {top_booking_picks.length} Highlighted
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {possible_bookings.map((pb, idx) => (
              <div
                key={`${pb.player}-${idx}`}
                className={`rounded-xl bg-[#111520] p-3 space-y-2 border ${
                  pb.verdict === 'Top Card Pick' ? 'border-amber-400/50' : 'border-[#2A2A32]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-bold text-white truncate">{pb.player}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                      pb.verdict === 'Top Card Pick'
                        ? 'bg-amber-400/20 text-amber-300'
                        : pb.verdict === 'Value Booking'
                          ? 'bg-[#C2FF38]/15 text-[#C2FF38]'
                          : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {pb.verdict}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {pb.team} · {pb.role} · {pb.expected_fouls} fouls/g
                </div>
                <div className="text-[10px] text-slate-400">{pb.reason}</div>
                <div className="flex items-center justify-between pt-1 border-t border-[#1e2433] text-[10px] font-mono">
                  <span>
                    YC <strong className="text-amber-300">{pb.yellow_prob}%</strong> @{pb.yellow_odds.toFixed(2)} · RC {pb.red_prob}%
                  </span>
                  {renderSlipBtn(`pb-${idx}`, 'Player Card', `${pb.player} To Be Booked`, pb.yellow_prob, pb.yellow_odds)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
