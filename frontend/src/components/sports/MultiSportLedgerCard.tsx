import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useMultiSportLedger } from '../../api/queries';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface MultiSportLedgerCardProps {
  sport: 'cricket' | 'basketball' | 'tennis' | 'all';
  title?: string;
}

export const MultiSportLedgerCard: React.FC<MultiSportLedgerCardProps> = ({
  sport,
  title = 'Prediction Settlement Ledger & Recorded Matches',
}) => {
  const { data, isLoading } = useMultiSportLedger(sport, 100);

  if (isLoading) return <LoadingSpinner label={`Loading ${sport} recorded ledger...`} />;
  if (!data) return null;

  const { summary, records } = data;

  return (
    <section className="rounded-2xl border border-[#242938] bg-[#161922] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#21e786]" />
          <h2 className="text-sm font-bold text-white">{title}</h2>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          {summary.total_records} Recorded · {summary.settled_count} Settled · {summary.pending_count} Pending
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#111520] border border-[#242938] p-3">
          <div className="text-[10px] uppercase font-mono text-slate-400">Win Rate</div>
          <div className="text-lg font-black font-mono text-[#21e786]">{summary.win_rate_pct}%</div>
        </div>
        <div className="rounded-xl bg-[#111520] border border-[#242938] p-3">
          <div className="text-[10px] uppercase font-mono text-slate-400">Record (W / L)</div>
          <div className="text-lg font-black font-mono text-white">
            <span className="text-[#21e786]">{summary.won_count}W</span> /{' '}
            <span className="text-rose-400">{summary.lost_count}L</span>
          </div>
        </div>
        <div className="rounded-xl bg-[#111520] border border-[#242938] p-3">
          <div className="text-[10px] uppercase font-mono text-slate-400">Net Return</div>
          <div className={`text-lg font-black font-mono ${summary.net_units >= 0 ? 'text-[#21e786]' : 'text-rose-400'}`}>
            {summary.net_units >= 0 ? `+${summary.net_units}u` : `${summary.net_units}u`}
          </div>
        </div>
        <div className="rounded-xl bg-[#111520] border border-[#242938] p-3">
          <div className="text-[10px] uppercase font-mono text-slate-400">Recorded Matches</div>
          <div className="text-lg font-black font-mono text-sky-300">{summary.total_records}</div>
        </div>
      </div>

      {records.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#242938] bg-[#111520]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#242938] text-[10px] uppercase text-slate-400 bg-[#0d111a]">
                <th className="py-2 px-3">League</th>
                <th className="py-2 px-3">Match</th>
                <th className="py-2 px-2">AI Pick</th>
                <th className="py-2 px-2 text-right">Odds</th>
                <th className="py-2 px-2 text-center">Score</th>
                <th className="py-2 px-3 text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1d2230]">
              {records.slice(0, 40).map((r) => (
                <tr key={`${r.sport}-${r.event_id}`} className="hover:bg-[#171c2b]">
                  <td className="py-2 px-3 text-[11px] font-mono text-slate-400">{r.league}</td>
                  <td className="py-2 px-3 font-semibold text-white">{r.fixture}</td>
                  <td className="py-2 px-2 text-[#FEE100] font-semibold">
                    {r.predicted_pick} <span className="text-slate-400 font-mono text-[10px]">({Math.round(r.predicted_prob)}%)</span>
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-amber-300">@{r.predicted_odds.toFixed(2)}</td>
                  <td className="py-2 px-2 text-center font-mono text-slate-300">
                    {r.home_score || r.away_score ? `${r.home_score ?? '—'} : ${r.away_score ?? '—'}` : r.status}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                        r.outcome_status === 'WON'
                          ? 'bg-[#21e786]/20 text-[#21e786]'
                          : r.outcome_status === 'LOST'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {r.outcome_status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
