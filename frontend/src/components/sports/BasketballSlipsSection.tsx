import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Flame, Layers, Plus, Share2, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { BasketballMatchItem, DailyPredictionSlip } from '../../api/types';
import { useSlipBuilder } from '../../context/SlipBuilderContext';
import { getSavedTimeZone } from '../../lib/utils';
import { ShareSlipModal, buildSlipShareText } from '../dashboard/ShareSlipModal';
import { TxBadge, TxCard, TxEmptyState, TxSectionHeader, TxTabBar } from '../ui/DesignSystem';
import { CrossSportSlipsBanner } from './CrossSportSlipsBanner';

type BasketballSlipTab = 'slips' | 'all' | 'live' | 'high_prob' | 'totals';

export interface BasketballSlipsSectionProps {
  matches: BasketballMatchItem[];
  selectedDate?: string;
}

export const BasketballSlipsSection: React.FC<BasketballSlipsSectionProps> = ({
  matches,
  selectedDate,
}) => {
  const [subTab, setSubTab] = useState<BasketballSlipTab>('slips');
  const [shareSlip, setShareSlip] = useState<DailyPredictionSlip | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { toggleLeg, hasLeg } = useSlipBuilder();
  const timeZone = useMemo(() => getSavedTimeZone(), []);
  const dateStr = selectedDate || new Date().toISOString().slice(0, 10);

  const allPicks = useMemo(() => {
    const out: Array<{
      id: string;
      match: BasketballMatchItem;
      market: string;
      pick: string;
      prob: number;
      odds: number;
      confidence: string;
      reason: string;
      isLive: boolean;
      isTotalOrSpread: boolean;
    }> = [];

    for (const m of matches) {
      if (m.status === 'FINISHED') continue;
      const isLive = m.status === 'LIVE';
      const recs = m.prediction.top_recommendations || [];
      if (recs.length > 0) {
        for (const r of recs) {
          const mLow = r.market.toLowerCase();
          out.push({
            id: `bb-${m.event_id}-${r.slip_key || r.market}`,
            match: m,
            market: r.market,
            pick: r.pick,
            prob: r.prob,
            odds: r.odds,
            confidence: r.confidence || (r.prob >= 65 ? 'Strong' : 'Lean'),
            reason: r.reason || `Elo & pace projection (${m.league.short_name})`,
            isLive,
            isTotalOrSpread: mLow.includes('total') || mLow.includes('spread') || mLow.includes('handicap'),
          });
        }
      } else {
        const ml = m.prediction.moneyline;
        const pickHome = ml.home_prob >= ml.away_prob;
        const bestProb = pickHome ? ml.home_prob : ml.away_prob;
        const bestOdds = pickHome ? ml.home_odds : ml.away_odds;
        out.push({
          id: `bb-${m.event_id}-ml`,
          match: m,
          market: 'Moneyline',
          pick: `${pickHome ? m.home_team.name : m.away_team.name} Win`,
          prob: bestProb,
          odds: bestOdds,
          confidence: bestProb >= 65 ? 'Strong' : 'Lean',
          reason: `Elo win probability ${bestProb}%`,
          isLive,
          isTotalOrSpread: false,
        });
      }
    }

    return out.sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return b.prob - a.prob;
    });
  }, [matches]);

  const curatedSlips = useMemo(() => {
    const buildSlip = (
      items: typeof allPicks,
      type: string,
      title: string,
      badge: string,
      description: string,
    ): DailyPredictionSlip | null => {
      // Deduplicate by match event_id
      const seen = new Set<string>();
      const unique = items.filter((p) => {
        if (seen.has(p.match.event_id)) return false;
        seen.add(p.match.event_id);
        return true;
      }).slice(0, 4);
      if (unique.length === 0) return null;
      const totalOdds = Number(unique.reduce((acc, p) => acc * Math.max(1.02, p.odds), 1).toFixed(2));
      const winProb = Number((unique.reduce((acc, p) => acc * (p.prob / 100), 1) * 100).toFixed(1));
      return {
        type,
        selections_count: unique.length,
        title,
        badge,
        description,
        source_tag: 'TACTICX BASKETBALL AI',
        total_odds: totalOdds,
        win_probability: winProb,
        recommended_stake: unique.length >= 3 ? '3u' : '4u',
        ev_edge: `${unique.length}-Leg Basketball`,
        outcome_status: 'PENDING',
        picks: unique.map((p) => ({
          match_id: Number(p.match.event_id) || 0,
          fixture: p.match.name,
          league: p.match.league.short_name,
          league_code: 'BASKETBALL',
          market: p.market,
          pick: p.pick,
          odds: p.odds,
          probability: p.prob / 100,
          confidence: p.prob >= 75 ? 'VERY HIGH' : p.prob >= 62 ? 'HIGH' : 'MEDIUM',
          ev_edge: `${p.prob}% Elo`,
          kickoff_utc: p.match.start_time_utc,
        })),
      };
    };

    const liveSlip = buildSlip(
      allPicks.filter((p) => p.isLive),
      'bb-live-only',
      'Live Basketball Only Slip',
      'Just Live Games',
      'Strictly live in-play Basketball games right now.',
    );
    const bankerSlip = buildSlip(
      allPicks.filter((p) => p.prob >= 60),
      'bb-banker',
      'Basketball High-Confidence Slip',
      'Top Elo Picks',
      'Highest probability Basketball winners & spreads.',
    );
    const totalsSlip = buildSlip(
      allPicks.filter((p) => p.isTotalOrSpread),
      'bb-totals',
      'Spreads & Totals Merged Slip',
      'Handicap + O/U',
      'Combined spread and projected point total edges.',
    );
    return [liveSlip, bankerSlip, totalsSlip].filter(Boolean) as DailyPredictionSlip[];
  }, [allPicks]);

  const filteredPicks = useMemo(() => {
    if (subTab === 'live') return allPicks.filter((p) => p.isLive);
    if (subTab === 'high_prob') return allPicks.filter((p) => p.prob >= 62);
    if (subTab === 'totals') return allPicks.filter((p) => p.isTotalOrSpread);
    return allPicks;
  }, [allPicks, subTab]);

  const liveCount = allPicks.filter((p) => p.isLive).length;
  const highCount = allPicks.filter((p) => p.prob >= 62).length;
  const totalsCount = allPicks.filter((p) => p.isTotalOrSpread).length;

  const handleCopySlip = async (key: string, slip: DailyPredictionSlip) => {
    try {
      await navigator.clipboard.writeText(buildSlipShareText(slip, dateStr));
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      <TxCard variant="accent" className="space-y-3">
        <TxSectionHeader
          icon={Sparkles}
          title="Basketball Slips & Live Model Picks"
          subtitle={`Ranked Elo, spread, live-only & shareable slips · ${dateStr}`}
          right={<TxBadge tone="accent">{allPicks.length} Active Edges</TxBadge>}
        />

        <TxTabBar
          activeTab={subTab}
          onChange={setSubTab}
          tabs={[
            { id: 'slips', label: 'Curated & Live Slips', icon: Layers, count: curatedSlips.length },
            { id: 'all', label: 'All Picks', icon: Sparkles, count: allPicks.length },
            { id: 'live', label: 'Live Now', icon: Flame, count: liveCount },
            { id: 'high_prob', label: 'High Confidence (62%+)', icon: Trophy, count: highCount },
            { id: 'totals', label: 'Spreads & Totals', icon: TrendingUp, count: totalsCount },
          ]}
        />
      </TxCard>

      {subTab === 'slips' ? (
        curatedSlips.length === 0 ? (
          <TxEmptyState
            icon={Layers}
            title="No Basketball slips available for this date"
            description="Select Today or a date with scheduled/live Basketball games."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {curatedSlips.map((slip) => (
              <TxCard key={slip.type} variant="surface" className="space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">{slip.title}</span>
                    <TxBadge tone={slip.type === 'bb-live-only' ? 'live' : 'accent'}>
                      {slip.badge}
                    </TxBadge>
                  </div>
                  <p className="text-[11px] text-slate-400">{slip.description}</p>

                  <div className="flex items-center justify-between text-xs font-mono bg-surface-base rounded-xl px-3 py-2 border border-surface-border">
                    <span>
                      Odds: <strong className="text-brand-500">{slip.total_odds.toFixed(2)}x</strong>
                    </span>
                    <span>
                      Prob: <strong className="text-white">{slip.win_probability}%</strong>
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {slip.picks.map((p, idx) => (
                      <Link
                        key={`${p.match_id}-${idx}`}
                        to={`/basketball/matches/${p.match_id}`}
                        className="flex items-center justify-between gap-2 text-xs bg-surface-base rounded-lg px-2.5 py-1.5 border border-surface-border hover:border-[#C2FF38]/50 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-slate-400 truncate">
                            {p.league} · {p.fixture}
                          </div>
                          <div className="font-semibold text-white truncate">{p.pick}</div>
                        </div>
                        <span className="font-mono text-brand-500 font-bold shrink-0">
                          @{p.odds.toFixed(2)}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-surface-border">
                  <button
                    type="button"
                    onClick={() => handleCopySlip(slip.type, slip)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-cardMuted text-slate-200 border border-surface-border hover:text-white"
                  >
                    {copiedId === slip.type ? (
                      <Check className="w-3.5 h-3.5 text-brand-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === slip.type ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareSlip(slip)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-brand-500 text-surface-base hover:bg-brand-600"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </TxCard>
            ))}
          </div>
        )
      ) : filteredPicks.length === 0 ? (
        <TxEmptyState
          icon={Sparkles}
          title="No active Basketball picks for this filter"
          description="Try switching to All Picks or selecting another date on the calendar."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredPicks.map((item) => {
            const added = hasLeg(item.id);
            const m = item.match;
            const singleSlip: DailyPredictionSlip = {
              type: 'single',
              selections_count: 1,
              title: `${m.league.short_name} — ${item.pick}`,
              badge: item.confidence,
              description: item.reason,
              source_tag: 'TACTICX BASKETBALL AI',
              total_odds: item.odds,
              win_probability: item.prob,
              recommended_stake: '3u',
              ev_edge: `${item.prob}% Elo`,
              outcome_status: 'PENDING',
              picks: [
                {
                  match_id: Number(m.event_id) || 0,
                  fixture: m.name,
                  league: m.league.short_name,
                  league_code: 'BASKETBALL',
                  market: item.market,
                  pick: item.pick,
                  odds: item.odds,
                  probability: item.prob / 100,
                  confidence: item.prob >= 75 ? 'VERY HIGH' : 'HIGH',
                  ev_edge: `${item.prob}% Elo`,
                  kickoff_at: m.start_time_utc,
                },
              ],
            };
            return (
              <TxCard key={item.id} variant="interactive" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <TxBadge tone="neutral">{m.league.short_name}</TxBadge>
                  <TxBadge tone={item.isLive ? 'live' : 'accent'}>
                    {item.isLive ? `● LIVE · ${m.status_detail}` : item.confidence}
                  </TxBadge>
                </div>

                <Link
                  to={`/basketball/matches/${m.event_id}`}
                  className="block text-xs font-semibold text-slate-300 hover:text-brand-500 transition-colors truncate"
                >
                  {m.name}
                </Link>

                <div className="rounded-xl bg-surface-base border border-surface-border p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span className="uppercase">{item.market}</span>
                    <span className="text-brand-500 font-bold">
                      {item.prob}% · @{item.odds.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">{item.pick}</div>
                  <div className="h-1.5 w-full rounded-full bg-surface-cardMuted overflow-hidden">
                    <div
                      className="h-full bg-brand-500"
                      style={{ width: `${Math.min(100, Math.max(8, item.prob))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{item.reason}</p>
                </div>

                <div className="flex items-center justify-between pt-1 gap-2">
                  <Link
                    to={`/basketball/matches/${m.event_id}`}
                    className="text-[11px] font-semibold text-sky-300 hover:underline"
                  >
                    Open Model →
                  </Link>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShareSlip(singleSlip)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-surface-cardMuted text-slate-200 border border-surface-border hover:text-white"
                      title="Share Pick"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Share</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleLeg({
                          id: item.id,
                          sport: 'basketball',
                          match_id: Number(m.event_id) || 0,
                          fixture: m.name,
                          league: m.league.short_name,
                          market: item.market,
                          pick: item.pick,
                          odds: item.odds,
                          probability: item.prob / 100,
                          ev_edge: `${item.prob}% Model`,
                          kickoff_utc: m.start_time_utc,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        added
                          ? 'bg-brand-500/20 text-brand-500 border-brand-500/40'
                          : 'bg-surface-cardMuted text-slate-200 border-surface-border hover:border-brand-500/40'
                      }`}
                    >
                      {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{added ? 'In Slip' : 'Add'}</span>
                    </button>
                  </div>
                </div>
              </TxCard>
            );
          })}
        </div>
      )}

      {/* Cross-Sport Merged & Live-Only Slips */}
      <CrossSportSlipsBanner selectedDate={dateStr} />

      <ShareSlipModal
        isOpen={Boolean(shareSlip)}
        onClose={() => setShareSlip(null)}
        slip={shareSlip}
        dateStr={dateStr}
        timeZone={timeZone}
      />
    </div>
  );
};
