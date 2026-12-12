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
import { CrossSportSlipsBanner } from './CrossSportSlipsBanner';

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

  const curatedWithLive = useMemo(() => {
    const base = data?.curated_slips || [];
    const livePicks = (data?.live_picks || []).slice(0, 4);
    const hasLiveSlip = base.some((s) => s.title.toLowerCase().includes('live'));
    if (livePicks.length === 0 || hasLiveSlip) return base;
    const totalOdds = Number(livePicks.reduce((acc, p) => acc * Math.max(1.02, p.odds), 1).toFixed(2));
    const winProb = Number((livePicks.reduce((acc, p) => acc * (p.probability / 100), 1) * 100).toFixed(1));
    const liveSlip: DailyPredictionSlip & { id?: string } = {
      id: 'cricket-live-only',
      type: 'live_only',
      selections_count: livePicks.length,
      title: 'Live Cricket Only Slip',
      badge: 'Just Live Games',
      description: 'Strictly currently LIVE in-play Cricket fixtures.',
      source_tag: 'TACTICX CRICKET LIVE',
      total_odds: totalOdds,
      win_probability: winProb,
      recommended_stake: '3u',
      ev_edge: `${livePicks.length} Live Legs`,
      outcome_status: 'PENDING',
      picks: livePicks.map((p) => ({
        match_id: Number(p.event_id) || 0,
        fixture: p.fixture,
        league: `${p.format_label} · ${p.league}`,
        league_code: 'CRICKET',
        market: p.market,
        pick: p.pick,
        odds: p.odds,
        probability: p.probability / 100,
        confidence: p.probability >= 75 ? 'VERY HIGH' : p.probability >= 62 ? 'HIGH' : 'MEDIUM',
        ev_edge: p.tactical_edge,
        kickoff_utc: p.start_time_utc,
      })),
    };
    return [liveSlip, ...base];
  }, [data]);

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
        className="rounded-xl border border-[#2A2A32] bg-[#0B101C] hover:border-[#3A3A45] p-3.5 space-y-2.5 transition-colors"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
              {p.format_label}
            </span>
            <span className="text-[11px] text-[#9ca3af] truncate">{p.league}</span>
          </div>
          {p.status === 'LIVE' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#ff4b4b]/15 text-[#ff4b4b] border border-[#ff4b4b]/30 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ff4b4b] animate-ping" />
              LIVE
            </span>
          ) : isWon ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/30 shrink-0">
              <CheckCircle2 className="w-3 h-3" />
              WON
            </span>
          ) : isLost ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 shrink-0">
              <XCircle className="w-3 h-3" />
              LOST
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#1D1D22] text-zinc-300 border border-[#2A2A32] shrink-0">
              UPCOMING
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <Link
            to={`/cricket/matches/${p.event_id}`}
            className="text-sm font-semibold text-white hover:text-[#C2FF38] truncate transition-colors"
          >
            {p.fixture}
          </Link>
          <span className="text-xs font-mono font-bold text-[#C2FF38] bg-[#141417] px-2 py-0.5 rounded border border-[#2A2A32] shrink-0">@{p.odds.toFixed(2)}</span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#141417] border border-[#2A2A32] px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[#C2FF38] shrink-0" />
            <span className="text-xs font-semibold text-[#C2FF38] truncate">{p.pick}</span>
          </div>
          <span className="text-xs font-bold text-white tabular-nums shrink-0">
            {p.probability}%
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#9ca3af] gap-2">
          <span className="truncate">{p.tactical_edge}</span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-zinc-300">{p.projected_total}</span>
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
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                  hasLeg(`cricket-${p.event_id}`)
                    ? 'bg-[#C2FF38] text-[#0B101C] border-[#C2FF38]'
                    : 'bg-[#141417] text-zinc-200 border-[#2A2A32] hover:border-[#C2FF38]/50 hover:text-white'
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
      className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#C2FF38]" />
            <h2 className="text-base font-bold text-white">
              Cricket Live Predictions, Betting Slips &amp; Outcomes
            </h2>
          </div>
          <p className="text-xs text-[#9ca3af] mt-0.5">
            High-return accumulators, high-probability bankers, live chase edges &amp; shareable bet slips.
          </p>
        </div>

        {summary && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-zinc-300">
              Live Edges: <strong className="text-[#C2FF38]">{summary.live_edges}</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-zinc-300">
              Slips: <strong className="text-white">{summary.slips_count}</strong>
            </span>
            {summary.settled_count > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-[#0B101C] border border-[#2A2A32] text-zinc-300">
                Track Record:{' '}
                <strong className="text-[#C2FF38]">
                  {summary.win_rate_pct}% ({summary.won_count}/{summary.settled_count})
                </strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#0B101C] p-1 border border-[#2A2A32]">
        <button
          type="button"
          onClick={() => setActiveTab('slips')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === 'slips'
              ? 'bg-[#C2FF38] text-[#0B101C]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Curated &amp; Live Slips ({curatedWithLive.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
            activeTab === 'live'
              ? 'bg-[#C2FF38]/20 text-[#C2FF38] border border-[#C2FF38]/35'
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
          {curatedWithLive.map((slip) => (
            <div
              key={slip.id || slip.title}
              className="rounded-2xl border border-[#2A2A32] bg-[#0B101C] overflow-hidden flex flex-col justify-between shadow-lg"
            >
              <div>
                <div className="px-4 py-3 bg-[#141417] border-b border-[#2A2A32] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[#C2FF38] text-[#0B101C]">
                        {slip.badge}
                      </span>
                      <span className="text-[10px] font-mono text-[#9ca3af]">
                        Stake: {slip.recommended_stake}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-white mt-1.5 truncate">{slip.title}</h3>
                  </div>

                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#1D1D22] border border-[#2A2A32] text-zinc-200 shrink-0">
                    {slip.picks.length} {slip.picks.length === 1 ? 'Leg' : 'Legs'}
                  </span>
                </div>

                <div className="p-3.5 space-y-2">
                  <p className="text-[11px] text-[#9ca3af] line-clamp-2">{slip.description}</p>

                  {/* Tight Legs */}
                  <div className="space-y-1.5 pt-1">
                    {slip.picks.map((leg, i) => (
                      <Link
                        key={i}
                        to={`/cricket/matches/${leg.match_id}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#141417] border border-[#2A2A32] hover:border-[#C2FF38]/50 transition-colors px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-100 truncate">{leg.fixture}</div>
                          <div className="text-[10px] text-[#9ca3af] truncate">{leg.league}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-bold text-[#C2FF38]">{leg.pick}</div>
                          <div className="text-[10px] font-mono text-[#9ca3af]">
                            @{leg.odds.toFixed(2)} · {Math.round(leg.probability * 100)}%
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>

              {/* Perforated Ticket Footer */}
              <div className="px-4 py-3 bg-[#141417] border-t border-dashed border-[#3A3A45] space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] text-[#9ca3af] font-mono uppercase">Total Odds</div>
                    <div className="text-lg font-black font-mono text-[#C2FF38] tabular-nums">
                      {slip.total_odds.toFixed(2)}x
                    </div>
                  </div>
                  <div className="flex-1 max-w-[140px] space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-[#9ca3af]">Win %</span>
                      <span className="font-bold text-white">{slip.win_probability}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#0B101C] overflow-hidden border border-[#2A2A32]">
                      <div
                        className="h-full bg-[#C2FF38] rounded-full"
                        style={{ width: `${Math.min(100, Math.max(4, slip.win_probability))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-mono text-[#C2FF38]">
                    {slip.ev_edge || `10u -> ${(slip.total_odds * 10).toFixed(1)}u`}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopySlip(slip)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#1D1D22] text-zinc-200 border border-[#2A2A32] hover:border-[#3A3A45] transition-colors"
                    >
                      {copiedId === (slip.id || slip.title) ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#C2FF38]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareSlip(slip)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#C2FF38] text-[#0B101C] hover:bg-[#a8e62e] transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share &amp; Image</span>
                    </button>
                  </div>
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

      <CrossSportSlipsBanner selectedDate={selectedDate} />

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
