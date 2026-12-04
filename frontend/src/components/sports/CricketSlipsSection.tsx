import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Layers,
  Plus,
  Share2,
  Sparkles,
  TrendingUp,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { CricketPickItem, DailyPredictionSlip } from '../../api/types';
import { ShareSlipModal, buildSlipShareText } from '../dashboard/ShareSlipModal';
import { useSlipBuilder } from '../../context/SlipBuilderContext';

type SlipTab = 'slips' | 'live' | 'high_prob' | 'outcomes';

export interface CricketSlipsSectionProps {
  initialTab?: SlipTab;
  selectedDate?: string;
}

export const CricketSlipsSection: React.FC<CricketSlipsSectionProps> = ({
  initialTab = 'slips',
  selectedDate,
}) => {
  const [activeTab, setActiveTab] = useState<SlipTab>(initialTab);
  const [shareSlip, setShareSlip] = useState<DailyPredictionSlip | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const todayStr = useMemo(() => selectedDate || new Date().toISOString().slice(0, 10), [selectedDate]);
  const timeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
    } catch {
      return 'local';
    }
  }, []);

  const query = useQuery({
    queryKey: ['cricket-predictions', selectedDate || 'today'],
    queryFn: ({ signal }) => apiClient.getCricketPredictions(selectedDate, false, signal),
    refetchInterval: 45_000,
  });

  const data = query.data;
  const summary = data?.summary;

  const handleCopySlip = async (slip: DailyPredictionSlip & { id?: string }) => {
    const text = buildSlipShareText(slip, todayStr);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(slip.id || slip.title);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const renderPickCard = (p: CricketPickItem) => {
    const isWon = p.outcome_status === 'WON';
    const isLost = p.outcome_status === 'LOST';
    return (
      <div
        key={p.event_id}
        className="rounded-xl border border-[#242938] bg-[#0e121b] p-3.5 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
              {p.format_label}
            </span>
            <span className="text-[11px] text-slate-400 truncate">{p.league}</span>
          </div>
          {p.status === 'LIVE' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
          ) : isWon ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
              <CheckCircle2 className="w-3 h-3" />
              WON
            </span>
          ) : isLost ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 shrink-0">
              <XCircle className="w-3 h-3" />
              LOST
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
              UPCOMING
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/cricket/matches/${p.event_id}`}
            className="text-sm font-semibold text-white hover:text-[#21e786] truncate transition-colors"
          >
            {p.fixture}
          </Link>
          <span className="text-xs font-mono text-amber-300 shrink-0">@{p.odds.toFixed(2)}</span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#151a26] border border-[#242938] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[#21e786] shrink-0" />
            <span className="text-xs font-semibold text-[#21e786] truncate">{p.pick}</span>
          </div>
          <span className="text-xs font-bold text-white tabular-nums shrink-0">
            {p.probability}%
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 gap-2">
          <span className="truncate">{p.tactical_edge}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-slate-300">{p.projected_total}</span>
            {p.status !== 'FINISHED' && (
              <button
                type="button"
                onClick={() =>
                  toggleLeg({
                    id: `cricket-${p.event_id}`,
                    sport: 'cricket',
                    match_id: p.match_id,
                    fixture: p.fixture,
                    league: `${p.format_label} · ${p.league}`,
                    market: p.market,
                    pick: p.pick,
                    odds: p.odds,
                    probability: p.probability / 100,
                    ev_edge: p.tactical_edge,
                    kickoff_utc: p.start_time_utc,
                  })
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                  hasLeg(`cricket-${p.event_id}`)
                    ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
                    : 'bg-[#161b28] text-slate-300 border-[#242938] hover:text-white'
                }`}
              >
                {hasLeg(`cricket-${p.event_id}`) ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>In Slip</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id="cricket-slips"
      className="rounded-xl border border-[#242938] bg-[#111520] p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#21e786]" />
            <h2 className="text-base font-bold text-white">
              Cricket Live Predictions, Betting Slips &amp; Outcomes
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            High-return accumulators, high-probability bankers, live chase edges &amp; shareable bet slips.
          </p>
        </div>

        {summary && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-[#161b28] border border-[#242938] text-slate-300">
              Live Edges: <strong className="text-emerald-400">{summary.live_edges}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#161b28] border border-[#242938] text-slate-300">
              Slips: <strong className="text-amber-300">{summary.slips_count}</strong>
            </span>
            {summary.settled_count > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-[#161b28] border border-[#242938] text-slate-300">
                Track Record:{' '}
                <strong className="text-[#21e786]">
                  {summary.win_rate_pct}% ({summary.won_count}/{summary.settled_count})
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#0d111a] p-1 border border-[#242938]">
        <button
          type="button"
          onClick={() => setActiveTab('slips')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === 'slips'
              ? 'bg-[#21e786] text-[#090d16]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Curated Slips &amp; High Return ({data?.curated_slips?.length ?? 0})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === 'live'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Live In-Play Edge ({data?.live_picks?.length ?? 0})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('high_prob')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === 'high_prob'
              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>High Possible Outcomes ({data?.high_probability_picks?.length ?? 0})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('outcomes')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === 'outcomes'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          <span>Live &amp; Settled Outcomes ({data?.settled_outcomes?.length ?? 0})</span>
        </button>
      </div>

      {/* Tab Content */}
      {query.isLoading ? (
        <div className="py-6 text-center text-xs text-slate-400">
          Building live Cricket slips &amp; probability rankings...
        </div>
      ) : activeTab === 'slips' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(data?.curated_slips || []).map((slip) => (
            <div
              key={slip.id || slip.title}
              className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 flex flex-col justify-between space-y-3"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[#21e786]/15 text-[#21e786] border border-[#21e786]/30">
                        {slip.badge}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Stake: {slip.recommended_stake}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white mt-1.5">{slip.title}</h3>
                    <p className="text-[11px] text-slate-400">{slip.description}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-lg font-extrabold text-amber-300 tabular-nums">
                      {slip.total_odds.toFixed(2)}x
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Win Prob: <span className="text-emerald-400 font-semibold">{slip.win_probability}%</span>
                    </div>
                  </div>
                </div>

                {/* Legs */}
                <div className="space-y-1.5 pt-2 border-t border-[#1e2433]">
                  {slip.picks.map((leg, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#141925] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 truncate">{leg.fixture}</div>
                        <div className="text-[10px] text-slate-400 truncate">{leg.league}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-semibold text-[#21e786]">{leg.pick}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          @{leg.odds.toFixed(2)} · {Math.round(leg.probability * 100)}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1e2433]">
                <span className="text-[11px] font-mono text-emerald-400">
                  {slip.ev_edge || `10u -> ${(slip.total_odds * 10).toFixed(1)}u`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopySlip(slip)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#161b28] text-slate-200 border border-[#242938] hover:border-slate-500 transition-colors"
                  >
                    {copiedId === (slip.id || slip.title) ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#21e786]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Text</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareSlip(slip)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#21e786]/15 text-[#21e786] border border-[#21e786]/35 hover:bg-[#21e786]/25 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share &amp; Copy Image</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : activeTab === 'live' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data?.live_picks || []).length === 0 ? (
            <p className="text-xs text-slate-400 col-span-full py-4">
              No live cricket matches in play right now. Check Upcoming or Curated Slips!
            </p>
          ) : (
            (data?.live_picks || []).map(renderPickCard)
          )}
        </div>
      ) : activeTab === 'high_prob' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data?.high_probability_picks || []).map(renderPickCard)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(data?.settled_outcomes || []).length === 0 ? (
            <p className="text-xs text-slate-400 col-span-full py-4">
              No finished matches settled yet in the current window.
            </p>
          ) : (
            (data?.settled_outcomes || []).map(renderPickCard)
          )}
        </div>
      )}

      <ShareSlipModal
        isOpen={Boolean(shareSlip)}
        onClose={() => setShareSlip(null)}
        slip={shareSlip}
        dateStr={todayStr}
        timeZone={timeZone}
      />
    </section>
  );
};
