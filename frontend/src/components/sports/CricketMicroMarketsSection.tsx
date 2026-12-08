import React, { useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Compass,
  Flame,
  Home,
  Plane,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react';
import { CricketMatchDetail } from '../../api/types';

export interface CricketMicroMarketsSectionProps {
  match: CricketMatchDetail;
}

type MarketTab = 'overview' | 'over' | 'sessions' | 'players' | 'specials';

function overThreshold(line: number, unit = 'runs'): string {
  const n = Math.ceil(line);
  return `${n}+ ${unit}`;
}

function underThreshold(line: number, unit = 'runs'): string {
  const n = Math.floor(line);
  if (n <= 0) return `0 ${unit} (Dot)`;
  if (n <= 10) return `0–${n} ${unit}`;
  return `Under ${n + 1} ${unit}`;
}

const ProbBar: React.FC<{
  labelLeft: string;
  probLeft: number;
  labelRight: string;
  probRight: number;
  highlight?: 'left' | 'right' | null;
}> = ({ labelLeft, probLeft, labelRight, probRight, highlight }) => {
  const leftW = Math.max(4, Math.min(96, probLeft));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-mono">
        <span className={highlight === 'left' ? 'text-[#FEE100] font-bold' : 'text-slate-300'}>
          {labelLeft} · <strong>{probLeft}%</strong>
        </span>
        <span className={highlight === 'right' ? 'text-sky-300 font-bold' : 'text-slate-400'}>
          <strong>{probRight}%</strong> · {labelRight}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#1a2234] overflow-hidden flex">
        <div
          className={highlight === 'left' ? 'bg-[#FEE100] h-full' : 'bg-[#FEE100]/65 h-full'}
          style={{ width: `${leftW}%` }}
        />
        <div
          className={highlight === 'right' ? 'bg-sky-400 h-full flex-1' : 'bg-sky-500/45 h-full flex-1'}
        />
      </div>
    </div>
  );
};

const RationaleBox: React.FC<{ pick: string; reason: string; confidence?: string }> = ({
  pick,
  reason,
  confidence,
}) => (
  <div className="rounded-lg bg-[#131926] border border-[#222b3d] px-3 py-2 text-[11px] space-y-0.5">
    <div className="flex items-center justify-between gap-2">
      <span className="font-bold text-[#FEE100]">Model Pick: {pick}</span>
      {confidence && (
        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/15 text-[#FEE100] border border-[#FEE100]/30">
          {confidence}
        </span>
      )}
    </div>
    <p className="text-slate-400 leading-snug">{reason}</p>
  </div>
);

export const CricketMicroMarketsSection: React.FC<CricketMicroMarketsSectionProps> = ({ match }) => {
  const mm = match.micromarkets;
  const [activeTab, setActiveTab] = useState<MarketTab>('overview');
  if (!mm) return null;

  const ctx = mm.prediction_context;
  const worm = mm.visualizations?.worm_series || [];
  const maxRuns = Math.max(10, ...worm.map((w) => Math.max(w.par_runs, w.projected_runs)));

  const W = 400;
  const H = 120;
  const parPoints = worm
    .map((w, i) => {
      const x = worm.length > 1 ? (i / (worm.length - 1)) * (W - 20) + 10 : W / 2;
      const y = H - 12 - (w.par_runs / maxRuns) * (H - 24);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const projPoints = worm
    .map((w, i) => {
      const x = worm.length > 1 ? (i / (worm.length - 1)) * (W - 20) + 10 : W / 2;
      const y = H - 12 - (w.projected_runs / maxRuns) * (H - 24);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const tabs: { id: MarketTab; label: string }[] = [
    { id: 'overview', label: 'Top Picks & Overview' },
    { id: 'over', label: 'Over & Delivery' },
    { id: 'sessions', label: 'Innings & Sessions' },
    { id: 'players', label: 'Batters & Bowlers' },
    { id: 'specials', label: 'Boundaries & Partnerships' },
  ];

  const allSessions = Object.values(mm.session_overs || {})
    .filter(Boolean)
    .sort((a, b) => a.overs - b.overs);
  const upcomingSessions = allSessions.filter((s) => s.is_upcoming !== false);
  const displaySessions = (upcomingSessions.length > 0 ? upcomingSessions : allSessions).slice(0, 4);

  return (
    <div className="space-y-4">
      {/* Statistical Drivers Banner: Team History + Pitch + Home/Away */}
      <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#FEE100]" />
            <h2 className="text-sm font-bold text-white">Prediction Context: Team History, Pitch &amp; Home/Away Splits</h2>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#FEE100]/15 text-[#FEE100] border border-[#FEE100]/30">
            Stage: {mm.phase_now}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              <Home className="w-3.5 h-3.5" />
              <span>{ctx?.home_record.team || match.home_team.name} · Home Split</span>
            </div>
            <div className="text-sm font-bold text-white font-mono">
              {ctx ? `${ctx.home_record.win_pct}% Win` : `${match.home_splits?.win_pct ?? 55}% Win`}
              <span className="text-xs font-normal text-slate-400 ml-2">
                ({ctx ? `${ctx.home_record.won}/${ctx.home_record.played}` : `${match.home_splits?.won ?? 0}/${match.home_splits?.played ?? 0}`})
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              Recent Form: <span className="text-slate-200">{ctx?.home_record.form || match.home_team.form_l5 || '—'}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
              <Plane className="w-3.5 h-3.5" />
              <span>{ctx?.away_record.team || match.away_team.name} · Away Split</span>
            </div>
            <div className="text-sm font-bold text-white font-mono">
              {ctx ? `${ctx.away_record.win_pct}% Win` : `${match.away_splits?.win_pct ?? 45}% Win`}
              <span className="text-xs font-normal text-slate-400 ml-2">
                ({ctx ? `${ctx.away_record.won}/${ctx.away_record.played}` : `${match.away_splits?.won ?? 0}/${match.away_splits?.played ?? 0}`})
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              Recent Form: <span className="text-slate-200">{ctx?.away_record.form || match.away_team.form_l5 || '—'}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-3 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Pitch &amp; H2H Edge</span>
            </div>
            <div className="text-sm font-bold text-white">
              {ctx?.pitch_label || match.venue_profile?.pitch_label || 'Balanced Pitch'}
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              Pitch Scoring: {(ctx?.venue_par_delta ?? match.venue_profile?.par_delta ?? 0) >= 0 ? '+' : ''}
              {ctx?.venue_par_delta ?? match.venue_profile?.par_delta ?? 0} runs vs average
              {ctx && ctx.h2h_record.total > 0
                ? ` · H2H ${ctx.h2h_record.home_wins}-${ctx.h2h_record.away_wins}`
                : ''}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#2A2A32]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                activeTab === tab.id
                  ? 'bg-[#FEE100] text-[#0B0B0D] border-[#FEE100]'
                  : 'bg-[#0e121b] text-slate-300 border-[#2A2A32] hover:text-white hover:border-[#3c4254]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: TOP PICKS & OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {mm.top_recommendations && mm.top_recommendations.length > 0 && (
            <section className="rounded-2xl border border-[#FEE100]/30 bg-[#111520] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#FEE100]" />
                  <h3 className="text-sm font-bold text-white">Top Model Predictions</h3>
                </div>
                <span className="text-[11px] text-slate-400">Driven by form, pitch par &amp; home/away splits</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {mm.top_recommendations.map((rec) => (
                  <div
                    key={rec.slip_key}
                    className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {rec.market}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FEE100]/20 text-[#FEE100]">
                        {rec.confidence}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-bold text-white">{rec.pick}</span>
                      <span className="text-sm font-mono font-bold text-[#FEE100]">{rec.prob}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#1a2234] overflow-hidden">
                      <div className="h-full bg-[#FEE100]" style={{ width: `${Math.min(100, rec.prob)}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{rec.reason}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Match Total + Team Innings Summary */}
          {(mm.match_total_runs || mm.team_innings_totals) && (
            <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#FEE100]" />
                <h3 className="text-sm font-bold text-white">Projected Match &amp; Team Innings #1 Totals</h3>
              </div>
              {mm.match_total_runs && (
                <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Total Runs in Match ({overThreshold(mm.match_total_runs.line)} vs {underThreshold(mm.match_total_runs.line)})
                    </span>
                    <span className="text-xs font-mono text-[#FEE100] font-bold">
                      Expected: {mm.match_total_runs.projected_total} runs
                    </span>
                  </div>
                  <ProbBar
                    labelLeft={overThreshold(mm.match_total_runs.line)}
                    probLeft={mm.match_total_runs.over_prob}
                    labelRight={underThreshold(mm.match_total_runs.line)}
                    probRight={mm.match_total_runs.under_prob}
                    highlight={mm.match_total_runs.over_prob >= mm.match_total_runs.under_prob ? 'left' : 'right'}
                  />
                  {mm.match_total_runs.recommendation && (
                    <RationaleBox
                      pick={mm.match_total_runs.recommendation.pick}
                      reason={mm.match_total_runs.recommendation.reason}
                      confidence={mm.match_total_runs.recommendation.confidence}
                    />
                  )}
                </div>
              )}
              {mm.team_innings_totals && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[mm.team_innings_totals.home, mm.team_innings_totals.away].map((tm) => (
                    <div key={tm.team} className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">{tm.team} 1st Innings Score</span>
                        <span className="text-xs font-mono text-sky-300 font-bold">Expected: {tm.projected_total}</span>
                      </div>
                      <ProbBar
                        labelLeft={overThreshold(tm.main_line)}
                        probLeft={tm.over_prob}
                        labelRight={underThreshold(tm.main_line)}
                        probRight={tm.under_prob}
                        highlight={tm.over_prob >= tm.under_prob ? 'left' : 'right'}
                      />
                      {tm.recommendation && (
                        <RationaleBox
                          pick={tm.recommendation.pick}
                          reason={tm.recommendation.reason}
                          confidence={tm.recommendation.confidence}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Scoring Worm & Phase Pace */}
          <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FEE100]" />
              <h3 className="text-sm font-bold text-white">Innings Pace &amp; Scoring Visualizations</h3>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Projected Run Worm vs Venue Par</span>
                  <div className="flex items-center gap-3 text-[10px] font-mono">
                    <span className="text-[#FEE100]">● Projected</span>
                    <span className="text-slate-400">● Venue Par</span>
                  </div>
                </div>
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-32 overflow-visible">
                  <line x1="10" y1={H - 12} x2={W - 10} y2={H - 12} stroke="#1e2433" strokeWidth="1" />
                  <line x1="10" y1={H / 2} x2={W - 10} y2={H / 2} stroke="#1e2433" strokeDasharray="3 3" strokeWidth="1" />
                  {parPoints && (
                    <polyline fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="4 4" points={parPoints} />
                  )}
                  {projPoints && <polyline fill="none" stroke="#FEE100" strokeWidth="2.5" points={projPoints} />}
                </svg>
                <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                  <span>Ov 1</span>
                  <span>Mid-Innings</span>
                  <span>Ov {worm[worm.length - 1]?.over ?? 20} ({worm[worm.length - 1]?.projected_runs ?? 0} runs)</span>
                </div>
              </div>

              <div className="rounded-xl border border-[#2A2A32] bg-[#0e121b] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-sky-400" />
                    Phase Run-Rate Projection
                  </span>
                  <span className="text-[10px] text-slate-400">Runs / Over</span>
                </div>
                <div className="space-y-2.5">
                  {(mm.visualizations?.phases || []).map((ph) => {
                    const pct = Math.min(100, Math.round((ph.rpo / 14) * 100));
                    return (
                      <div key={ph.phase} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-300 font-medium">{ph.phase}</span>
                          <span className="font-mono text-[#FEE100]">{ph.rpo} RPO</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#1a2234] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FEE100] to-amber-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: OVER & DELIVERY */}
      {activeTab === 'over' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Runs in Over */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[#FEE100]" />
                Runs in This / Next Over
              </span>
              <span className="text-[11px] font-mono text-sky-300">Expected: {mm.over_runs.expected_runs} runs</span>
            </div>
            <ProbBar
              labelLeft={overThreshold(mm.over_runs.line)}
              probLeft={mm.over_runs.over_prob}
              labelRight={underThreshold(mm.over_runs.line)}
              probRight={mm.over_runs.under_prob}
              highlight={mm.over_runs.recommendation?.side === 'over' ? 'left' : 'right'}
            />
            {mm.over_runs.lines && mm.over_runs.lines.length > 0 && (
              <div className="space-y-2 pt-1">
                {mm.over_runs.lines.map((ln) => (
                  <div key={ln.line} className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-2.5">
                    <ProbBar
                      labelLeft={overThreshold(ln.line)}
                      probLeft={ln.over_prob}
                      labelRight={underThreshold(ln.line)}
                      probRight={ln.under_prob}
                      highlight={ln.over_prob >= ln.under_prob ? 'left' : 'right'}
                    />
                  </div>
                ))}
              </div>
            )}
            {mm.over_runs.recommendation && (
              <RationaleBox
                pick={mm.over_runs.recommendation.pick}
                reason={mm.over_runs.recommendation.reason}
                confidence={mm.over_runs.recommendation.confidence}
              />
            )}
          </div>

          {/* Over & Innings Odd/Even */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-amber-300" />
                Over &amp; Innings #1 Odd / Even
              </span>
            </div>
            <div className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-3">
              <div className="text-[11px] text-slate-300 font-semibold mb-1.5">Runs in Next Over: Odd or Even</div>
              <ProbBar
                labelLeft="Odd total"
                probLeft={mm.odd_even.over_odd_prob}
                labelRight="Even total"
                probRight={mm.odd_even.over_even_prob}
                highlight={mm.odd_even.recommendation?.side === 'odd' ? 'left' : 'right'}
              />
            </div>
            <div className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-3">
              <div className="text-[11px] text-slate-300 font-semibold mb-1.5">1st Innings Final Score: Even or Odd</div>
              <ProbBar
                labelLeft="Even total"
                probLeft={mm.odd_even.innings_even_prob}
                labelRight="Odd total"
                probRight={mm.odd_even.innings_odd_prob}
                highlight={mm.odd_even.innings_even_prob >= mm.odd_even.innings_odd_prob ? 'left' : 'right'}
              />
            </div>
            {mm.odd_even.recommendation && (
              <RationaleBox
                pick={mm.odd_even.recommendation.pick}
                reason={mm.odd_even.recommendation.reason}
                confidence={mm.odd_even.recommendation.confidence}
              />
            )}
          </div>

          {/* Next Delivery Exact & O/U */}
          {mm.delivery_runs && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#FEE100]" />
                  Exact runs off delivery &amp; Runs total in delivery
                </span>
                <span className="text-[10px] font-mono text-sky-300">Next Delivery</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {mm.delivery_runs.exact.map((ex) => {
                  const isRec = mm.delivery_runs?.recommendation?.side === ex.outcome;
                  return (
                    <div
                      key={ex.outcome}
                      className={`rounded-lg bg-[#0e121b] p-2.5 border ${
                        isRec ? 'border-[#FEE100]/60' : 'border-[#2A2A32]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-white">{ex.outcome}</span>
                        {isRec && <span className="text-[9px] font-bold text-[#FEE100]">PICK</span>}
                      </div>
                      <div className="text-sm font-mono font-bold text-[#FEE100] mt-1">{ex.prob}%</div>
                    </div>
                  );
                })}
              </div>
              <div className="space-y-2 pt-1">
                {mm.delivery_runs.totals.map((dt) => (
                  <div key={dt.line} className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-2.5">
                    <ProbBar
                      labelLeft={overThreshold(dt.line)}
                      probLeft={dt.over_prob}
                      labelRight={underThreshold(dt.line)}
                      probRight={dt.under_prob}
                      highlight={dt.over_prob >= dt.under_prob ? 'left' : 'right'}
                    />
                  </div>
                ))}
              </div>
              {mm.delivery_runs.recommendation && (
                <RationaleBox
                  pick={mm.delivery_runs.recommendation.pick}
                  reason={mm.delivery_runs.recommendation.reason}
                  confidence={mm.delivery_runs.recommendation.confidence}
                />
              )}
            </div>
          )}

          {/* Next Wicket Method & Runs Before Dismissal */}
          <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#ff4b4b]" />
                Next Wicket Method &amp; Runs Before Dismissal
              </span>
              <span className="text-[11px] font-mono text-amber-300">
                Wicket in next 2 overs: {mm.next_wicket.in_next_2_overs_prob}%
              </span>
            </div>

            {mm.next_wicket.two_way && (
              <div className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-2.5">
                <ProbBar
                  labelLeft={mm.next_wicket.two_way[0].method}
                  probLeft={mm.next_wicket.two_way[0].prob}
                  labelRight={mm.next_wicket.two_way[1].method}
                  probRight={mm.next_wicket.two_way[1].prob}
                  highlight={mm.next_wicket.two_way[0].prob >= mm.next_wicket.two_way[1].prob ? 'left' : 'right'}
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(mm.next_wicket.six_way || mm.next_wicket.methods).map((wm) => {
                const isRec = mm.next_wicket.recommendation?.side === wm.method;
                return (
                  <div
                    key={wm.method}
                    className={`rounded-lg bg-[#0e121b] p-2.5 border ${
                      isRec ? 'border-[#FEE100]/60' : 'border-[#2A2A32]'
                    }`}
                  >
                    <div className="text-[11px] text-slate-300 font-semibold">{wm.method}</div>
                    <div className="text-sm font-mono font-bold text-[#FEE100] mt-0.5">{wm.prob}%</div>
                  </div>
                );
              })}
            </div>

            {mm.next_wicket.runs_before_dismissal && (
              <div className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-3 space-y-2">
                <div className="text-[11px] font-semibold text-white">
                  Runs Scored Before Next Wicket
                </div>
                <ProbBar
                  labelLeft={overThreshold(mm.next_wicket.runs_before_dismissal.line)}
                  probLeft={mm.next_wicket.runs_before_dismissal.over_prob}
                  labelRight={underThreshold(mm.next_wicket.runs_before_dismissal.line)}
                  probRight={mm.next_wicket.runs_before_dismissal.under_prob}
                  highlight={
                    mm.next_wicket.runs_before_dismissal.over_prob >= mm.next_wicket.runs_before_dismissal.under_prob
                      ? 'left'
                      : 'right'
                  }
                />
                <ProbBar
                  labelLeft="Even total"
                  probLeft={mm.next_wicket.runs_before_dismissal.even_prob}
                  labelRight="Odd total"
                  probRight={mm.next_wicket.runs_before_dismissal.odd_prob}
                />
              </div>
            )}

            {mm.next_wicket.recommendation && (
              <RationaleBox
                pick={mm.next_wicket.recommendation.pick}
                reason={mm.next_wicket.recommendation.reason}
                confidence={mm.next_wicket.recommendation.confidence}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 3: INNINGS & SESSIONS */}
      {activeTab === 'sessions' && (
        <div className="space-y-4">
          {mm.team_innings_totals && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[mm.team_innings_totals.home, mm.team_innings_totals.away].map((tm) => (
                <div key={tm.team} className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-[#2A2A32]">
                    <div>
                      <div className="text-xs font-bold text-white">{tm.team} 1st Innings Total</div>
                      <div className="text-[11px] font-mono text-[#9ca3af]">Expected Score: {tm.projected_total} runs</div>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#141925] border border-[#2A2A32] text-[#FEE100]">
                      Main Target: {overThreshold(tm.main_line)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {tm.lines.map((ln) => (
                      <div key={ln.line} className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-2.5">
                        <ProbBar
                          labelLeft={overThreshold(ln.line)}
                          probLeft={ln.over_prob}
                          labelRight={underThreshold(ln.line)}
                          probRight={ln.under_prob}
                          highlight={ln.over_prob >= ln.under_prob ? 'left' : 'right'}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-2.5">
                    <ProbBar
                      labelLeft={`${tm.team}: ${overThreshold(tm.sixes_line, 'sixes')}`}
                      probLeft={tm.sixes_over_prob}
                      labelRight={underThreshold(tm.sixes_line, 'sixes')}
                      probRight={tm.sixes_under_prob}
                      highlight={tm.sixes_over_prob >= tm.sixes_under_prob ? 'left' : 'right'}
                    />
                  </div>
                  {tm.recommendation && (
                    <RationaleBox
                      pick={tm.recommendation.pick}
                      reason={tm.recommendation.reason}
                      confidence={tm.recommendation.confidence}
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {mm.innings_total_ladder && (
              <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Total runs (Innings Over / Under)</span>
                  <span className="text-[11px] font-mono text-[#FEE100]">Expected: {mm.innings_total_ladder.projected_total}</span>
                </div>
                <div className="space-y-2">
                  {mm.innings_total_ladder.lines.map((ln) => (
                    <div key={ln.line} className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-2.5">
                      <ProbBar
                        labelLeft={overThreshold(ln.line)}
                        probLeft={ln.over_prob}
                        labelRight={underThreshold(ln.line)}
                        probRight={ln.under_prob}
                        highlight={ln.over_prob >= ln.under_prob ? 'left' : 'right'}
                      />
                    </div>
                  ))}
                </div>
                {mm.innings_total_ladder.recommendation && (
                  <RationaleBox
                    pick={mm.innings_total_ladder.recommendation.pick}
                    reason={mm.innings_total_ladder.recommendation.reason}
                    confidence={mm.innings_total_ladder.recommendation.confidence}
                  />
                )}
              </div>
            )}

            {mm.session_overs && (
              <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Innings Over-Bracket Sessions</span>
                  <span className="text-[10px] font-mono text-amber-300">Upcoming Brackets</span>
                </div>
                <div className="space-y-3">
                  {displaySessions.map((sess) => (
                    <div key={sess.overs} className="rounded-lg bg-[#0e121b] border border-[#2A2A32] p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">First {sess.overs} Overs</span>
                        <span className="font-mono text-sky-300">Expected: {sess.expected_runs} runs</span>
                      </div>
                      {(sess.lines && sess.lines.length > 0 ? sess.lines : [{
                        line: sess.line,
                        over_prob: sess.over_prob,
                        under_prob: sess.under_prob,
                      }]).map((ln) => (
                        <ProbBar
                          key={ln.line}
                          labelLeft={overThreshold(ln.line)}
                          probLeft={ln.over_prob}
                          labelRight={underThreshold(ln.line)}
                          probRight={ln.under_prob}
                          highlight={ln.over_prob >= ln.under_prob ? 'left' : 'right'}
                        />
                      ))}
                      <ProbBar
                        labelLeft="Even"
                        probLeft={sess.even_prob}
                        labelRight="Odd"
                        probRight={sess.odd_prob}
                      />
                      {sess.recommendation && (
                        <RationaleBox
                          pick={sess.recommendation.pick}
                          reason={sess.recommendation.reason}
                          confidence={sess.recommendation.confidence}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: BATTERS & BOWLERS */}
      {activeTab === 'players' && (
        <div className="space-y-4">
          {mm.player_to_score.length > 0 && (
            <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-5 space-y-3">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#FEE100]" />
                Individual total runs · Runs Even / Odd · Catch out (2-way)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {mm.player_to_score.map((pm, idx) => {
                  const isBest = pm.recommendation?.verdict === 'Recommended' || pm.recommendation?.verdict === 'Cleared';
                  return (
                    <div
                      key={`${pm.player}-${idx}`}
                      className={`rounded-xl bg-[#0e121b] p-4 space-y-2.5 border ${
                        isBest ? 'border-[#FEE100]/50' : 'border-[#2A2A32]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-bold text-white">{pm.player}</span>
                          <span className="text-[11px] font-mono text-slate-400 ml-2">{pm.current_score}</span>
                        </div>
                        {pm.recommendation && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isBest ? 'bg-[#FEE100]/20 text-[#FEE100]' : 'bg-slate-700/40 text-slate-300'
                            }`}
                          >
                            {pm.recommendation.verdict}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="text-sky-300 font-semibold">{pm.market}</span>
                        <span className="font-mono font-bold text-[#FEE100]">{pm.prob}%</span>
                      </div>

                      {pm.expected_runs !== undefined && (
                        <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-mono bg-[#141925] rounded-lg py-1.5 px-2 text-slate-300">
                          <span>Exp Runs <strong className="text-[#FEE100]">{pm.expected_runs}</strong></span>
                          <span>4s / 6s <strong className="text-sky-300">{pm.expected_fours ?? 0} / {pm.expected_sixes ?? 0}</strong></span>
                          <span>Strike Rate <strong className="text-amber-300">{pm.expected_sr ?? 100}</strong></span>
                        </div>
                      )}

                      {pm.line !== undefined && pm.over_prob !== undefined && pm.under_prob !== undefined && (
                        <div className="space-y-2 pt-1">
                          <ProbBar
                            labelLeft={overThreshold(pm.line)}
                            probLeft={pm.over_prob}
                            labelRight={underThreshold(pm.line)}
                            probRight={pm.under_prob}
                            highlight={pm.over_prob >= pm.under_prob ? 'left' : 'right'}
                          />
                          {pm.even_prob !== undefined && pm.odd_prob !== undefined && (
                            <ProbBar
                              labelLeft="Runs Even"
                              probLeft={pm.even_prob}
                              labelRight="Odd"
                              probRight={pm.odd_prob}
                            />
                          )}
                          {pm.caught_prob !== undefined && pm.not_caught_prob !== undefined && (
                            <ProbBar
                              labelLeft="Dismissed Caught"
                              probLeft={pm.caught_prob}
                              labelRight="Not Caught"
                              probRight={pm.not_caught_prob}
                            />
                          )}
                        </div>
                      )}

                      {pm.recommendation && (
                        <p className="text-[11px] text-slate-400 leading-snug">{pm.recommendation.reason}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {mm.bowler_projections && mm.bowler_projections.length > 0 && (
            <section className="rounded-2xl border border-[#2A2A32] bg-[#111520] p-5 space-y-3">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#FEE100]" />
                Bowler Wicket Predictions (Expected Wickets · 1+ Wkt · 2+ Wkts · Economy)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {mm.bowler_projections.map((bw, idx) => (
                  <div
                    key={`${bw.player}-${idx}`}
                    className={`rounded-xl bg-[#0e121b] p-4 space-y-2.5 border ${
                      bw.verdict === 'Top Wicket Pick' ? 'border-[#FEE100]/50' : 'border-[#2A2A32]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-bold text-white">{bw.player}</span>
                        <span className="text-[11px] font-mono text-slate-400 ml-2">{bw.current_figures}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          bw.verdict === 'Top Wicket Pick'
                            ? 'bg-[#FEE100]/20 text-[#FEE100]'
                            : 'bg-slate-700/40 text-slate-300'
                        }`}
                      >
                        {bw.verdict}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono bg-[#141925] rounded-lg px-3 py-1.5">
                      <span>Expected Wickets: <strong className="text-[#FEE100]">{bw.expected_wickets}</strong></span>
                      <span>Economy: <strong className="text-sky-300">{bw.expected_economy}/ov</strong></span>
                    </div>
                    <ProbBar
                      labelLeft="1+ Wicket"
                      probLeft={bw.one_plus_prob}
                      labelRight="2+ Wkts"
                      probRight={bw.two_plus_prob}
                      highlight="left"
                    />
                    <p className="text-[11px] text-slate-400 leading-snug">{bw.reason}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 5: BOUNDARIES & PARTNERSHIPS */}
      {activeTab === 'specials' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">Total Match Sixes</span>
            </div>
            <ProbBar
              labelLeft={overThreshold(mm.boundaries.sixes_line, 'sixes')}
              probLeft={mm.boundaries.over_sixes_prob}
              labelRight={underThreshold(mm.boundaries.sixes_line, 'sixes')}
              probRight={mm.boundaries.under_sixes_prob}
              highlight={mm.boundaries.recommendation?.side === 'over' ? 'left' : 'right'}
            />
            {mm.boundaries.recommendation && (
              <RationaleBox
                pick={mm.boundaries.recommendation.pick}
                reason={mm.boundaries.recommendation.reason}
                confidence={mm.boundaries.recommendation.confidence}
              />
            )}
          </div>

          {mm.first_partnership && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
              <div className="text-xs font-bold text-white">Best 1st Partnership (3-Way)</div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div className="p-2.5 rounded-lg bg-[#0e121b] border border-[#2A2A32]">
                  <div className="text-[11px] text-slate-400 truncate">{mm.first_partnership.home_team}</div>
                  <div className="text-sm font-bold text-[#FEE100] mt-0.5">{mm.first_partnership.home_prob}%</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0e121b] border border-[#2A2A32]">
                  <div className="text-[11px] text-slate-400">Draw</div>
                  <div className="text-sm font-bold text-slate-300 mt-0.5">{mm.first_partnership.draw_prob}%</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0e121b] border border-[#2A2A32]">
                  <div className="text-[11px] text-slate-400 truncate">{mm.first_partnership.away_team}</div>
                  <div className="text-sm font-bold text-sky-300 mt-0.5">{mm.first_partnership.away_prob}%</div>
                </div>
              </div>
              {mm.first_partnership.recommendation && (
                <RationaleBox
                  pick={mm.first_partnership.recommendation.pick}
                  reason={mm.first_partnership.recommendation.reason}
                  confidence={mm.first_partnership.recommendation.confidence}
                />
              )}
            </div>
          )}

          {mm.boundaries.next_over_four_yes_prob !== undefined && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
              <div className="text-xs font-bold text-white">Next Over Boundary &amp; Dismissal Probabilities</div>
              <ProbBar
                labelLeft="Boundary Four: Yes"
                probLeft={mm.boundaries.next_over_four_yes_prob}
                labelRight="No"
                probRight={mm.boundaries.next_over_four_no_prob ?? roundPct(100 - mm.boundaries.next_over_four_yes_prob)}
              />
              {mm.boundaries.next_over_six_yes_prob !== undefined && (
                <ProbBar
                  labelLeft="Boundary Six: Yes"
                  probLeft={mm.boundaries.next_over_six_yes_prob}
                  labelRight="No"
                  probRight={mm.boundaries.next_over_six_no_prob ?? roundPct(100 - mm.boundaries.next_over_six_yes_prob)}
                />
              )}
              {mm.next_wicket.in_next_over_yes_prob !== undefined && (
                <ProbBar
                  labelLeft="Dismissal in Over: Yes"
                  probLeft={mm.next_wicket.in_next_over_yes_prob}
                  labelRight="No"
                  probRight={mm.next_wicket.in_next_over_no_prob ?? roundPct(100 - mm.next_wicket.in_next_over_yes_prob)}
                />
              )}
            </div>
          )}

          {mm.boundaries.total_fours_even_prob !== undefined && (
            <div className="rounded-xl border border-[#2A2A32] bg-[#111520] p-4 space-y-3">
              <div className="text-xs font-bold text-white">Match Totals: Even / Odd Splits</div>
              <ProbBar
                labelLeft="Total Fours: Even"
                probLeft={mm.boundaries.total_fours_even_prob}
                labelRight="Odd"
                probRight={roundPct(100 - mm.boundaries.total_fours_even_prob)}
              />
              {mm.boundaries.total_sixes_even_prob !== undefined && (
                <ProbBar
                  labelLeft="Total Sixes: Even"
                  probLeft={mm.boundaries.total_sixes_even_prob}
                  labelRight="Odd"
                  probRight={roundPct(100 - mm.boundaries.total_sixes_even_prob)}
                />
              )}
              {mm.boundaries.total_extras_even_prob !== undefined && (
                <ProbBar
                  labelLeft="Total Extras: Even"
                  probLeft={mm.boundaries.total_extras_even_prob}
                  labelRight="Odd"
                  probRight={roundPct(100 - mm.boundaries.total_extras_even_prob)}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

function roundPct(val: number): number {
  return Math.round(val * 10) / 10;
}
