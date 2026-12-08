import React, { useMemo, useState } from 'react';
import { Check, Copy, Share2, Ticket, Trash2, X } from 'lucide-react';
import { useSlipBuilder } from '../../context/SlipBuilderContext';
import { DailyPredictionSlip } from '../../api/types';
import { ShareSlipModal, buildSlipShareText } from '../dashboard/ShareSlipModal';

export const SlipBuilderDrawer: React.FC = () => {
  const { legs, isOpen, setIsOpen, removeLeg, clearSlip } = useSlipBuilder();
  const [stakeUnits, setStakeUnits] = useState<number>(5);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
    } catch {
      return 'local';
    }
  }, []);

  const totalOdds = useMemo(
    () => Number(legs.reduce((acc, l) => acc * (l.odds || 1), 1).toFixed(2)),
    [legs],
  );
  const winProbPct = useMemo(
    () => Number((legs.reduce((acc, l) => acc * (l.probability || 0.5), 1) * 100).toFixed(1)),
    [legs],
  );
  const potentialReturn = useMemo(
    () => Number((stakeUnits * totalOdds).toFixed(2)),
    [stakeUnits, totalOdds],
  );

  const hasCricket = legs.some((l) => l.sport === 'cricket');
  const hasFootball = legs.some((l) => l.sport === 'football');
  const hasBasketball = legs.some((l) => l.sport === 'basketball');
  const sportCount = [hasCricket, hasFootball, hasBasketball].filter(Boolean).length;

  const builtSlip: DailyPredictionSlip = useMemo(
    () => ({
      type: 'custom',
      selections_count: legs.length,
      title:
        sportCount > 1
          ? 'Custom Merged Multi-Sport Slip'
          : hasCricket
          ? 'Custom Cricket Accumulator'
          : hasBasketball
          ? 'Custom Basketball Accumulator'
          : 'Custom Football Accumulator',
      badge: `${legs.length}-Leg ${sportCount > 1 ? 'Merged' : 'Custom'} Slip`,
      description: `User-curated ${legs.length}-leg slip (${stakeUnits}u -> ${potentialReturn}u)`,
      source_tag:
        sportCount > 1
          ? 'TACTICX MERGED SLIP'
          : hasCricket
          ? 'TACTICX CRICKET AI'
          : hasBasketball
          ? 'TACTICX BASKETBALL AI'
          : 'TACTICX CUSTOM SLIP',
      total_odds: totalOdds,
      win_probability: winProbPct,
      recommended_stake: `${stakeUnits}u`,
      ev_edge: `${stakeUnits}u -> ${potentialReturn}u return`,
      outcome_status: 'PENDING',
      picks: legs.map((l) => ({
        match_id: l.match_id,
        fixture: l.fixture,
        league: l.league,
        league_code:
          l.sport === 'cricket'
            ? 'CRICKET'
            : l.sport === 'basketball'
            ? 'BASKETBALL'
            : l.league,
        market: l.market,
        pick: l.pick,
        odds: l.odds,
        probability: l.probability,
        confidence: l.probability >= 0.80 ? ('VERY HIGH' as const) : l.probability >= 0.65 ? ('HIGH' as const) : ('MEDIUM' as const),
        ev_edge: l.ev_edge,
        kickoff_utc: l.kickoff_utc,
      })),
    }),
    [legs, stakeUnits, potentialReturn, totalOdds, winProbPct, hasCricket, hasFootball, hasBasketball, sportCount],
  );

  if (legs.length === 0) {
    return null;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildSlipShareText(builtSlip, todayStr));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      {/* Floating Slip Pill */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-20 md:bottom-5 right-4 md:right-5 z-40 inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-[#FEE100] text-[#0B0B0D] font-bold text-xs shadow-2xl hover:bg-[#e5c900] transition-all"
        >
          <Ticket className="w-4 h-4" />
          <span>
            My Slip ({legs.length} {legs.length === 1 ? 'leg' : 'legs'})
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#0B0B0D]/15 font-mono">
            {totalOdds.toFixed(2)}x
          </span>
        </button>
      )}

      {/* Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end" onClick={() => setIsOpen(false)}>
          <div
            className="w-full max-w-md h-full bg-[#141417] border-l border-[#2A2A32] p-5 flex flex-col justify-between shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#2A2A32] pb-3">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-[#FEE100]" />
                  <h3 className="text-sm font-bold text-white">Custom Slip Builder ({legs.length})</h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={clearSlip}
                    className="text-[11px] text-rose-400 hover:text-rose-300 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="p-1 rounded-lg text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {legs.map((leg) => (
                  <div
                    key={leg.id}
                    className="rounded-xl border border-[#2A2A32] bg-[#0B0B0D] p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase font-mono text-[#9ca3af] truncate">
                        {leg.sport} · {leg.league}
                      </div>
                      <div className="text-xs font-semibold text-white truncate mt-0.5">
                        {leg.fixture}
                      </div>
                      <div className="text-xs font-semibold text-[#FEE100] mt-1">
                        {leg.pick}{' '}
                        <span className="font-mono text-[#FEE100] bg-[#141417] px-1.5 py-0.5 rounded border border-[#2A2A32] ml-1">@{leg.odds.toFixed(2)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLeg(leg.id)}
                      className="p-1 rounded text-[#9ca3af] hover:text-rose-400 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-4 border-t border-dashed border-[#3A3A45]">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9ca3af]">Stake (units)</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 5, 10].map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setStakeUnits(u)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold border transition-colors ${
                        stakeUnits === u
                          ? 'bg-[#FEE100] text-[#0B0B0D] border-[#FEE100]'
                          : 'bg-[#0B0B0D] text-zinc-300 border-[#2A2A32] hover:border-[#3A3A45]'
                      }`}
                    >
                      {u}u
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#0B0B0D] border border-[#2A2A32] p-3 grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Total Odds</div>
                  <div className="text-sm font-black font-mono text-[#FEE100] tabular-nums">{totalOdds.toFixed(2)}x</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Win Prob</div>
                  <div className="text-sm font-bold font-mono text-white tabular-nums">{winProbPct}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9ca3af]">Est. Return</div>
                  <div className="text-sm font-bold font-mono text-[#FEE100] tabular-nums">{potentialReturn}u</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#1D1D22] text-zinc-200 border border-[#2A2A32] hover:border-[#3A3A45]"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#FEE100]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Text'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#FEE100] text-[#0B0B0D] hover:bg-[#e5c900]"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share &amp; Image</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ShareSlipModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        slip={builtSlip}
        dateStr={todayStr}
        timeZone={timeZone}
      />
    </>
  );
};
