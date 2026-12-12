import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, Flame, Layers, Plus, Share2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { useBasketballMatches, useDailySlips } from '../../api/queries';
import { DailyPredictionSlip } from '../../api/types';
import { useSlipBuilder } from '../../context/SlipBuilderContext';
import { getSavedTimeZone, getTodayString } from '../../lib/utils';
import { ShareSlipModal, buildSlipShareText } from '../dashboard/ShareSlipModal';
import { TxBadge, TxCard, TxSectionHeader } from '../ui/DesignSystem';

export interface CrossSportSlipsBannerProps {
  selectedDate?: string;
}

export const CrossSportSlipsBanner: React.FC<CrossSportSlipsBannerProps> = ({ selectedDate }) => {
  const timeZone = useMemo(() => getSavedTimeZone(), []);
  const dateStr = selectedDate || getTodayString(timeZone);
  const [shareSlip, setShareSlip] = useState<DailyPredictionSlip | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const footballQuery = useDailySlips(dateStr, timeZone);
  const cricketQuery = useQuery({
    queryKey: ['cricket-predictions', dateStr],
    queryFn: ({ signal }) => apiClient.getCricketPredictions(dateStr, false, signal),
    staleTime: 30_000,
  });
  const basketballQuery = useBasketballMatches({
    league: 'all',
    date: dateStr,
    tz: timeZone === 'local' ? 'UTC' : timeZone,
  });

  const { mergedSlip, liveOnlySlip } = useMemo(() => {
    type RawLeg = {
      id: string;
      sport: 'football' | 'cricket' | 'basketball';
      match_id: number;
      fixture: string;
      league: string;
      league_code: string;
      market: string;
      pick: string;
      odds: number;
      prob: number;
      ev_edge: string;
      kickoff_utc: string;
      isLive: boolean;
    };

    const pool: RawLeg[] = [];

    // Football picks
    for (const r of footballQuery.data?.ranked_predictions || []) {
      const bo = r.best_outcome;
      if (!bo) continue;
      const odds = Number(bo.odds || 1.5);
      const prob = Number(bo.probability || 0.65);
      pool.push({
        id: `fb-${r.match_id}-${bo.market}`,
        sport: 'football',
        match_id: r.match_id,
        fixture: r.fixture,
        league: r.league_name || r.league_code,
        league_code: r.league_code,
        market: bo.market,
        pick: bo.pick,
        odds,
        prob: prob > 1 ? prob / 100 : prob,
        ev_edge: bo.ev_edge || 'Football AI',
        kickoff_utc: r.kickoff_at || dateStr,
        isLive: r.status === 'LIVE',
      });
    }

    // Cricket picks
    const cricketPool = [
      ...(cricketQuery.data?.live_picks || []),
      ...(cricketQuery.data?.high_probability_picks || []),
    ];
    const seenCricket = new Set<string>();
    for (const c of cricketPool) {
      if (c.status === 'FINISHED' || seenCricket.has(c.event_id)) continue;
      seenCricket.add(c.event_id);
      pool.push({
        id: `cricket-${c.event_id}`,
        sport: 'cricket',
        match_id: Number(c.event_id) || 0,
        fixture: c.fixture,
        league: `${c.format_label} · ${c.league}`,
        league_code: 'CRICKET',
        market: c.market,
        pick: c.pick,
        odds: Number(c.odds || 1.5),
        prob: Number(c.probability || 60) / 100,
        ev_edge: c.tactical_edge || 'Cricket ML',
        kickoff_utc: c.start_time_utc,
        isLive: c.status === 'LIVE',
      });
    }

    // Basketball picks
    for (const b of basketballQuery.data?.matches || []) {
      if (b.status === 'FINISHED') continue;
      const top = b.prediction.top_recommendations?.[0];
      const ml = b.prediction.moneyline;
      const homeFav = ml.home_prob >= ml.away_prob;
      const prob = top ? top.prob / 100 : (homeFav ? ml.home_prob : ml.away_prob) / 100;
      const odds = top ? top.odds : homeFav ? ml.home_odds : ml.away_odds;
      pool.push({
        id: `bb-${b.event_id}`,
        sport: 'basketball',
        match_id: Number(b.event_id) || 0,
        fixture: b.name,
        league: b.league.short_name,
        league_code: 'BASKETBALL',
        market: top?.market || 'Moneyline',
        pick: top?.pick || `${homeFav ? b.home_team.name : b.away_team.name} Win`,
        odds: Number(odds || 1.6),
        prob,
        ev_edge: top ? `${top.prob}% Elo` : 'Basketball Elo',
        kickoff_utc: b.start_time_utc,
        isLive: b.status === 'LIVE',
      });
    }

    const buildSlip = (
      legs: RawLeg[],
      title: string,
      badge: string,
      sourceTag: string,
      desc: string,
    ): DailyPredictionSlip | null => {
      if (legs.length === 0) return null;
      const totalOdds = Number(legs.reduce((a, l) => a * Math.max(1.02, l.odds), 1).toFixed(2));
      const winProb = Number((legs.reduce((a, l) => a * Math.max(0.1, l.prob), 1) * 100).toFixed(1));
      return {
        type: sourceTag,
        selections_count: legs.length,
        title,
        badge,
        description: desc,
        source_tag: sourceTag,
        total_odds: totalOdds,
        win_probability: winProb,
        recommended_stake: legs.length >= 4 ? '2u' : '3u',
        ev_edge: `${legs.length}-Leg ${sourceTag === 'LIVE GAMES ONLY' ? 'Live' : 'Merged'}`,
        outcome_status: 'PENDING',
        picks: legs.map((l) => ({
          match_id: l.match_id,
          fixture: l.fixture,
          league: l.league,
          league_code: l.league_code,
          market: l.market,
          pick: l.pick,
          odds: l.odds,
          probability: l.prob,
          confidence: l.prob >= 0.78 ? 'VERY HIGH' : l.prob >= 0.64 ? 'HIGH' : 'MEDIUM',
          ev_edge: l.ev_edge,
          kickoff_at: l.kickoff_utc,
        })),
      };
    };

    // Best merged slip: pick top 2 from each available sport sorted by prob
    const bySport = (sp: RawLeg['sport']) =>
      pool.filter((p) => p.sport === sp).sort((a, b) => b.prob - a.prob).slice(0, 2);
    const mergedLegs = [...bySport('football'), ...bySport('cricket'), ...bySport('basketball')].slice(0, 6);

    // Live-only slip: strictly LIVE matches across all sports
    const liveLegs = pool.filter((p) => p.isLive).sort((a, b) => b.prob - a.prob).slice(0, 5);

    return {
      mergedSlip: buildSlip(
        mergedLegs,
        'Merged Multi-Sport Slip',
        'Football + Cricket + Basketball',
        'TACTICX MERGED SLIP',
        'Top high-confidence edges merged across all active sports.',
      ),
      liveOnlySlip: buildSlip(
        liveLegs,
        'Live Games Only Slip',
        `${liveLegs.length} Live In-Play`,
        'LIVE GAMES ONLY',
        'Strictly currently LIVE fixtures across Football, Cricket & Basketball.',
      ),
    };
  }, [footballQuery.data, cricketQuery.data, basketballQuery.data, dateStr]);

  if (!mergedSlip && !liveOnlySlip) return null;

  const cards = [
    liveOnlySlip ? { key: 'live-only', slip: liveOnlySlip, isLive: true } : null,
    mergedSlip ? { key: 'merged-all', slip: mergedSlip, isLive: false } : null,
  ].filter(Boolean) as Array<{ key: string; slip: DailyPredictionSlip; isLive: boolean }>;

  const handleCopy = async (key: string, slip: DailyPredictionSlip) => {
    try {
      await navigator.clipboard.writeText(buildSlipShareText(slip, dateStr));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleLoadIntoSlip = (slip: DailyPredictionSlip) => {
    slip.picks.forEach((p, idx) => {
      const sport: 'football' | 'cricket' | 'basketball' =
        p.league_code === 'CRICKET'
          ? 'cricket'
          : p.league_code === 'BASKETBALL'
          ? 'basketball'
          : 'football';
      const id = `cross-${p.league_code}-${p.match_id}-${idx}`;
      if (!hasLeg(id)) {
        toggleLeg({
          id,
          sport,
          match_id: p.match_id,
          fixture: p.fixture,
          league: p.league,
          market: p.market,
          pick: p.pick,
          odds: p.odds,
          probability: p.probability > 1 ? p.probability / 100 : p.probability,
          ev_edge: p.ev_edge,
          kickoff_utc: p.kickoff_at || dateStr,
        });
      }
    });
  };

  return (
    <TxCard variant="accent" className="space-y-3">
      <TxSectionHeader
        icon={Layers}
        title="Merged Multi-Sport & Live-Only Slips"
        subtitle="Combine Football, Cricket & Basketball or share strictly Live In-Play slips"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {cards.map(({ key, slip, isLive }) => (
          <div
            key={key}
            className="rounded-xl border border-surface-border bg-surface-base p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isLive ? (
                  <Flame className="w-4 h-4 text-rose-400" />
                ) : (
                  <Layers className="w-4 h-4 text-brand-500" />
                )}
                <span className="text-sm font-bold text-white">{slip.title}</span>
              </div>
              <TxBadge tone={isLive ? 'live' : 'accent'}>{slip.badge}</TxBadge>
            </div>

            <div className="flex items-center justify-between text-xs font-mono bg-surface-card rounded-lg px-3 py-2 border border-surface-border">
              <span className="text-slate-300">
                Odds: <strong className="text-brand-500">{slip.total_odds.toFixed(2)}x</strong>
              </span>
              <span className="text-slate-300">
                Win Prob: <strong className="text-white">{slip.win_probability}%</strong>
              </span>
              <span className="text-slate-400">{slip.selections_count} legs</span>
            </div>

            <div className="divide-y divide-surface-border border-y border-surface-border">
              {slip.picks.map((p, idx) => {
                const lgU = (p.league || '').toUpperCase();
                const href =
                  lgU.includes('NBA') || lgU.includes('WNBA') || lgU.includes('FIBA') || lgU.includes('NCAA') || lgU.includes('EURO')
                    ? `/basketball/matches/${p.match_id}`
                    : lgU.includes('T20') || lgU.includes('ODI') || lgU.includes('TEST') || lgU.includes('CRICKET') || lgU.includes('IPL')
                    ? `/cricket/matches/${p.match_id}`
                    : `/matches/${p.match_id}`;
                return (
                  <Link
                    key={`${p.match_id}-${idx}`}
                    to={href}
                    className="flex items-center justify-between gap-2 text-xs py-2 px-1 hover:bg-surface-cardMuted/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-sans text-slate-600 dark:text-slate-400 truncate">
                        {p.league} · {p.fixture}
                      </div>
                      <div className="font-semibold font-sans text-slate-900 dark:text-white truncate">{p.pick}</div>
                    </div>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-[#C2FF38] font-bold shrink-0">
                      @{p.odds.toFixed(2)}
                    </span>
                  </Link>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleLoadIntoSlip(slip)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-cardMuted text-slate-200 border border-surface-border hover:border-brand-500/40"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add All</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopy(key, slip)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-cardMuted text-slate-200 border border-surface-border hover:text-white"
              >
                {copiedKey === key ? <Check className="w-3.5 h-3.5 text-brand-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey === key ? 'Copied' : 'Copy'}</span>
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
          </div>
        ))}
      </div>

      <ShareSlipModal
        isOpen={Boolean(shareSlip)}
        onClose={() => setShareSlip(null)}
        slip={shareSlip}
        dateStr={dateStr}
        timeZone={timeZone}
      />
    </TxCard>
  );
};
