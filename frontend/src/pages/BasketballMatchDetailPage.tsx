import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Trophy } from 'lucide-react';
import { useBasketballMatchDetail } from '../api/queries';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorCard } from '../components/common/ErrorCard';
import { BasketballMicroMarketsSection } from '../components/sports/BasketballMicroMarketsSection';

export const BasketballMatchDetailPage: React.FC = () => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const { data: m, isLoading, error } = useBasketballMatchDetail(eventId);

  if (isLoading) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 py-10">
        <LoadingSpinner label="Assembling Basketball Four Factors, Spreads & Player PRA Props..." />
      </div>
    );
  }

  if (error || !m) {
    return (
      <div className="max-w-[1400px] mx-auto px-4 py-10">
        <ErrorCard message="Basketball match not found or feed unavailable." />
      </div>
    );
  }

  const ml = m.prediction.moneyline;
  const reg = m.prediction.three_way_reg;
  const ps = m.prediction.projected_score;

  return (
    <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/basketball"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Basketball</span>
        </Link>
        <span className="text-[11px] font-mono text-slate-400">
          {m.league.name} · {m.status_detail || m.status}
        </span>
      </div>

      {/* Match Header */}
      <section className="rounded-2xl border border-[#242938] bg-[#161922] p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          {/* Away */}
          <div className="flex items-center gap-3">
            {m.away_team.logo && (
              <img src={m.away_team.logo} alt={m.away_team.short_name} className="w-12 h-12 object-contain" />
            )}
            <div>
              <div className="text-lg font-extrabold text-white">{m.away_team.name}</div>
              <div className="text-xs font-mono text-slate-400">
                Away · {m.away_team.record || '—'} · ML {ml.away_prob}% (@{ml.away_odds.toFixed(2)})
              </div>
            </div>
          </div>

          {/* Score / Projection Center */}
          <div className="text-center space-y-1">
            {m.away_team.score !== null && m.home_team.score !== null ? (
              <div className="text-3xl font-black font-mono text-white">
                {m.away_team.score} <span className="text-slate-500">:</span> {m.home_team.score}
              </div>
            ) : (
              <div className="text-2xl font-black font-mono text-[#21e786]">
                Proj {ps.away} – {ps.home}
              </div>
            )}
            <div className="text-xs font-mono text-amber-300">
              Spread {ps.spread > 0 ? `+${ps.spread}` : ps.spread} · Total O/U {ps.total_line}
            </div>
            {m.venue && (
              <div className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                <span>{m.venue}</span>
              </div>
            )}
          </div>

          {/* Home */}
          <div className="flex items-center md:justify-end gap-3">
            <div className="md:text-right">
              <div className="text-lg font-extrabold text-white">{m.home_team.name}</div>
              <div className="text-xs font-mono text-slate-400">
                Home · {m.home_team.record || '—'} · ML {ml.home_prob}% (@{ml.home_odds.toFixed(2)})
              </div>
            </div>
            {m.home_team.logo && (
              <img src={m.home_team.logo} alt={m.home_team.short_name} className="w-12 h-12 object-contain" />
            )}
          </div>
        </div>

        {/* 3-Way Regulation (1X2) + Quarter Line Scores */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#242938]">
          <div className="rounded-xl bg-[#111520] border border-[#242938] p-3 space-y-2">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#21e786]" />
              <span>3-Way Regulation (1X2 incl. Overtime Tie)</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
              <div className="rounded-lg bg-[#161922] border border-[#242938] p-2">
                <div className="text-[10px] text-slate-400">{m.home_team.short_name}</div>
                <strong className="text-[#21e786]">{reg.home_prob}%</strong>{' '}
                <span className="text-amber-300">@{reg.home_odds.toFixed(2)}</span>
              </div>
              <div className="rounded-lg bg-[#161922] border border-[#242938] p-2">
                <div className="text-[10px] text-slate-400">Draw / OT</div>
                <strong className="text-slate-200">{reg.draw_ot_prob}%</strong>{' '}
                <span className="text-amber-300">@{reg.draw_ot_odds.toFixed(2)}</span>
              </div>
              <div className="rounded-lg bg-[#161922] border border-[#242938] p-2">
                <div className="text-[10px] text-slate-400">{m.away_team.short_name}</div>
                <strong className="text-sky-300">{reg.away_prob}%</strong>{' '}
                <span className="text-amber-300">@{reg.away_odds.toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#111520] border border-[#242938] p-3 space-y-2">
            <div className="text-xs font-bold text-slate-200">Quarter / Period Line Scores</div>
            {m.home_team.linescores.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-center font-mono text-xs">
                  <thead>
                    <tr className="text-[10px] text-slate-400 border-b border-[#242938]">
                      <th className="text-left py-1">Team</th>
                      {m.home_team.linescores.map((_, idx) => (
                        <th key={idx} className="py-1">Q{idx + 1}</th>
                      ))}
                      <th className="py-1 text-white">T</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-[#1c2130]">
                      <td className="text-left py-1 font-bold text-slate-200">{m.away_team.short_name}</td>
                      {m.away_team.linescores.map((v, idx) => (
                        <td key={idx} className="py-1 text-slate-300">{v}</td>
                      ))}
                      <td className="py-1 font-bold text-white">{m.away_team.score ?? '—'}</td>
                    </tr>
                    <tr>
                      <td className="text-left py-1 font-bold text-slate-200">{m.home_team.short_name}</td>
                      {m.home_team.linescores.map((v, idx) => (
                        <td key={idx} className="py-1 text-slate-300">{v}</td>
                      ))}
                      <td className="py-1 font-bold text-white">{m.home_team.score ?? '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                Pre-game — projected quarters &amp; Four Factors breakdown shown below.
              </div>
            )}
          </div>
        </div>
      </section>

      <BasketballMicroMarketsSection match={m} />
    </div>
  );
};
