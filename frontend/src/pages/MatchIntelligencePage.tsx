import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw, Share2 } from 'lucide-react';
import { useMatchIntelligence, useMatch, usePredictionSnapshots, useMatchEvaluation, useStatProjections, useMatchStatComparison, useMatchTacticalDiagnostics } from '../api/queries';
import { MatchHeader } from '../components/intelligence/MatchHeader';
import { SharePredictionModal } from '../components/intelligence/SharePredictionModal';
import { QuickPredictionSummaryCard } from '../components/intelligence/QuickPredictionSummaryCard';
import { CorePredictionCard } from '../components/intelligence/CorePredictionCard';
import { ExpectedGoalsCard } from '../components/intelligence/ExpectedGoalsCard';
import { DerivedMarketsCard } from '../components/intelligence/DerivedMarketsCard';
import { SituationalStatsCard } from '../components/intelligence/SituationalStatsCard';
import { FootballPlayerScoringCard } from '../components/intelligence/FootballPlayerScoringCard';
import { FootballCardsAnalyticsCard } from '../components/intelligence/FootballCardsAnalyticsCard';
import { MatchStatComparisonCard } from '../components/intelligence/MatchStatComparisonCard';
import { TacticalDiagnosticsCard } from '../components/intelligence/TacticalDiagnosticsCard';
import { CorrectScoreGrid } from '../components/intelligence/CorrectScoreGrid';
import { UncertaintySection } from '../components/intelligence/UncertaintySection';
import { ModelAgreementTable } from '../components/intelligence/ModelAgreementTable';
import { MarketComparisonCard } from '../components/intelligence/MarketComparisonCard';
import { HistoricalAnaloguesCard } from '../components/intelligence/HistoricalAnaloguesCard';
import { ScenarioAnalysisCard } from '../components/intelligence/ScenarioAnalysisCard';
import { MiroFishSection } from '../components/intelligence/MiroFishSection';
import { ExplanationSection } from '../components/intelligence/ExplanationSection';
import { DataQualitySection } from '../components/intelligence/DataQualitySection';
import { EvaluationSection } from '../components/intelligence/EvaluationSection';
import { PredictionExecutionSection } from '../components/intelligence/PredictionExecutionSection';
import { WarningsSection } from '../components/intelligence/WarningsSection';
import { ProvenanceSection } from '../components/intelligence/ProvenanceSection';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorCard } from '../components/common/ErrorCard';
import { CrossCompHistoryAndH2H, CrossCompH2HPayload } from '../components/common/CrossCompHistoryAndH2H';
import { apiClient } from '../api/client';

export const MatchIntelligencePage: React.FC = () => {
  const { matchId } = useParams<{ matchId: string }>();
  const idNum = parseInt(matchId || '0', 10);

  const [temporalMode, setTemporalMode] = useState<string>('strict_prematch');
  const [activeTab, setActiveTab] = useState<'markets' | 'h2h' | 'table' | 'comparison' | 'analysis' | 'telemetry'>('markets');
  const [shareOpen, setShareOpen] = useState<boolean>(false);

  const { data: footballCtx, isLoading: ctxLoading } = useQuery({
    queryKey: ['football-match-context', idNum],
    enabled: Boolean(idNum) && activeTab === 'table',
    queryFn: ({ signal }) => apiClient.getFootballMatchContext(idNum, signal),
    staleTime: 300_000,
  });

  const { data: h2hData, isLoading: h2hLoading } = useQuery<CrossCompH2HPayload>({
    queryKey: ['match-h2h-history', idNum],
    enabled: Boolean(idNum) && activeTab === 'h2h',
    queryFn: async () => {
      const res = await fetch(`/api/v1/matches/${idNum}/h2h-history`);
      if (!res.ok) throw new Error('Failed to load cross-competition history & H2H');
      return res.json();
    },
    staleTime: 300_000,
  });

  const { data: matchFallback } = useMatch(idNum);
  const { data: execution, isLoading: executionLoading } = usePredictionSnapshots(idNum);
  const { data: matchEvaluation, isLoading: evaluationLoading } = useMatchEvaluation(idNum);
  const { data: statProjections, isLoading: statProjLoading } = useStatProjections(idNum);
  const { data: statComparison, isLoading: comparisonLoading } = useMatchStatComparison(idNum);
  const { data: tacticalDiagnostics, isLoading: tacticalLoading } = useMatchTacticalDiagnostics(idNum);
  const {
    data: intel,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useMatchIntelligence(idNum, {
    mode: temporalMode,
    response_mode: 'standard',
  });

  if (isLoading) {
    const loadingMatchSection = matchFallback
      ? {
          match_id: idNum,
          home_team: {
            team_id: matchFallback.home_team_id ?? undefined,
            name: matchFallback.home_team_name ?? undefined,
            short_name: matchFallback.home_team_name ?? undefined,
          },
          away_team: {
            team_id: matchFallback.away_team_id ?? undefined,
            name: matchFallback.away_team_name ?? undefined,
            short_name: matchFallback.away_team_name ?? undefined,
          },
          competition: {
            id: matchFallback.league_id,
            name: matchFallback.league_name,
            code: matchFallback.league_code,
          },
          kickoff: matchFallback.kickoff_at || '',
          status: matchFallback.status || 'SCHEDULED',
          venue: null,
          round: null,
          season: '2026/27',
          attendance: null,
          sources: [],
        }
      : null;

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/matches"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Explorer</span>
          </Link>
          <div className="flex items-center gap-2 text-xs font-mono text-[#C2FF38]">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Assembling AI Match Models...</span>
          </div>
        </div>

        {loadingMatchSection ? (
          <MatchHeader match={loadingMatchSection} onShare={() => setShareOpen(true)} />
        ) : (
          <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-6 animate-pulse space-y-3">
            <div className="h-4 w-48 bg-[#2A2A32] rounded" />
            <div className="h-8 w-3/4 bg-[#1e2433] rounded" />
            <div className="h-3 w-40 bg-[#2A2A32] rounded" />
          </div>
        )}

        <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-6">
          <LoadingSpinner label={`Assembling Canonical Intelligence for Match #${idNum}...`} />
        </div>
      </div>
    );
  }

  if (error || !intel) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-4">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1 text-xs font-mono text-slate-400 hover:text-slate-200"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Match Explorer</span>
        </Link>
        <ErrorCard
          error={error as Error}
          title={`Intelligence Unavailable for Match #${idNum}`}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const matchSection = intel.match;
  const homeName = matchSection.home_team?.name || matchFallback?.home_team_name || 'Home';
  const awayName = matchSection.away_team?.name || matchFallback?.away_team_name || 'Away';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Breadcrumb & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-slate-200 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Explorer</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-[#C2FF38] hover:bg-[#a8e62e] text-[#0B101C] shadow-sm transition-colors"
            title="Share Match Prediction Snapshot"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share Prediction</span>
          </button>

          <div className="flex items-center gap-2 text-xs font-mono bg-[#141417] px-3 py-1.5 rounded-lg border border-[#2A2A32]">
            <span className="text-[#9ca3af]">Mode:</span>
            <select
              value={temporalMode}
              onChange={(e) => setTemporalMode(e.target.value)}
              className="bg-transparent text-slate-200 font-semibold focus:outline-none cursor-pointer"
            >
              <option value="strict_prematch" className="bg-[#141417]">Strict Prematch</option>
              <option value="historical_estimated" className="bg-[#141417]">Historical Estimated</option>
            </select>
          </div>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="p-2 rounded-lg border border-[#2A2A32] bg-[#141417] text-slate-300 hover:text-white hover:border-[#3A3A45] transition-colors disabled:opacity-50"
            title="Refresh Canonical Document"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#C2FF38]' : ''}`} />
          </button>
        </div>
      </div>

      {/* 1. Hero Match Header */}
      <MatchHeader
        match={matchSection}
        cutoff={intel.cutoff}
        onShare={() => setShareOpen(true)}
      />

      {/* 1b. Quick Match Predictions & Projected Stats Summary Card (Corners, Cards, Scores, Over/Under) */}
      <QuickPredictionSummaryCard
        intel={intel}
        statProjections={statProjections}
        statComparison={statComparison}
        homeTeamName={homeName}
        awayTeamName={awayName}
        onShare={() => setShareOpen(true)}
      />

      {/* Share Prediction Screenshot Modal */}
      <SharePredictionModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        intel={intel}
        homeTeamName={homeName}
        awayTeamName={awayName}
        statProjections={statProjections}
        statComparison={statComparison}
      />

      {/* Parimatch Segmented Navigation Tabs */}
      <div className="rounded-2xl bg-[#141417] border border-[#2A2A32] p-1.5 shadow-sm">
        <nav className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap no-scrollbar" aria-label="Tabs">
          <button
            onClick={() => setActiveTab('markets')}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs font-sans flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'markets'
                ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
            }`}
          >
            <span>Core Predictions & Markets</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                activeTab === 'markets'
                  ? 'bg-[#0B101C]/15 text-[#0B101C] font-semibold'
                  : 'bg-[#0B101C] text-zinc-300 border border-[#2A2A32]'
              }`}
            >
              1X2 / xG / Scores
            </span>
          </button>

          <button
            onClick={() => setActiveTab('h2h')}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs font-sans flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'h2h'
                ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
            }`}
          >
            <span>History &amp; H2H (All Comps)</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                activeTab === 'h2h'
                  ? 'bg-[#0B101C]/15 text-[#0B101C] font-semibold'
                  : 'bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/25'
              }`}
            >
              Leagues • Cups • UCL
            </span>
          </button>

          <button
            onClick={() => setActiveTab('table')}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs font-sans flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'table'
                ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
            }`}
          >
            <span>League Table &amp; Home/Away</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                activeTab === 'table'
                  ? 'bg-[#0B101C]/15 text-[#0B101C] font-semibold'
                  : 'bg-sky-500/10 text-sky-300 border border-sky-500/25'
              }`}
            >
              Standings • Splits
            </span>
          </button>

          <button
            onClick={() => setActiveTab('comparison')}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs font-sans flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'comparison'
                ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
            }`}
          >
            <span>Match Results vs Model</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                activeTab === 'comparison'
                  ? 'bg-[#0B101C]/15 text-[#0B101C] font-semibold'
                  : 'bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/25'
              }`}
            >
              {statComparison?.is_finished ? 'Verified Actuals' : 'Projections Ready'}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('analysis')}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs font-sans flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'analysis'
                ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
            }`}
          >
            <span>MiroFish & Scenarios</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                activeTab === 'analysis'
                  ? 'bg-[#0B101C]/15 text-[#0B101C] font-semibold'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/25'
              }`}
            >
              Qualitative AI
            </span>
          </button>

          <button
            onClick={() => setActiveTab('telemetry')}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs font-sans flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === 'telemetry'
                ? 'bg-[#C2FF38] text-[#0B101C] font-bold shadow-sm'
                : 'text-[#9ca3af] hover:text-white hover:bg-[#1D1D22]'
            }`}
          >
            <span>Audit & Cryptographic Telemetry</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                activeTab === 'telemetry'
                  ? 'bg-[#0B101C]/15 text-[#0B101C] font-semibold'
                  : 'bg-[#0B101C] text-zinc-300 border border-[#2A2A32]'
              }`}
            >
              Provenance & Quality
            </span>
          </button>
        </nav>
      </div>

      {/* TAB 1: Core Predictions & Markets */}
      {activeTab === 'markets' && (
        <div className="space-y-6">
          {/* Post-Match Actual Score & Prediction Comparison Section (When Match is Completed or has Scores) */}
          {statComparison && (statComparison.is_finished || statComparison.has_score) && (
            <MatchStatComparisonCard
              comparison={statComparison}
              isLoading={comparisonLoading}
              homeTeamName={homeName}
              awayTeamName={awayName}
            />
          )}

          {/* 2. Core 1X2 Prediction & 3. Expected Goals */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <CorePredictionCard
                prediction={intel.core_prediction}
                cutoff={intel.cutoff}
                homeTeamName={homeName}
                awayTeamName={awayName}
              />
            </div>
            <div className="lg:col-span-5">
              <ExpectedGoalsCard
                goals={intel.expected_goals}
                homeTeamName={homeName}
                awayTeamName={awayName}
              />
            </div>
          </div>

          {/* 4. Derived Markets */}
          <DerivedMarketsCard
            markets={intel.derived_markets}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />

          {/* 4a. Post-Match Tactical & Weakness Report OR Pre-Match Mismatch */}
          <TacticalDiagnosticsCard
            diagnostics={tacticalDiagnostics}
            isLoading={tacticalLoading}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />

          {/* 4b. Situational Props & Match Stats (Corners, Shots, Cards) */}
          <SituationalStatsCard
            projections={statProjections}
            homeTeamName={homeName}
            awayTeamName={awayName}
            isLoading={statProjLoading}
          />

          {/* 4c. Who Will Score? Player Goalscorer & Expected Goals (xG) */}
          <FootballPlayerScoringCard
            playerScoring={footballCtx?.player_scoring}
            matchId={idNum}
            fixture={`${homeName} v ${awayName}`}
            league={intel.match.competition?.name || 'Football'}
            kickoffUtc={intel.match.kickoff}
          />

          {/* 4d. Yellow Cards, Red Cards & Possible Player Bookings */}
          <FootballCardsAnalyticsCard
            cardAnalytics={footballCtx?.card_analytics}
            matchId={idNum}
            fixture={`${homeName} v ${awayName}`}
            league={intel.match.competition?.name || 'Football'}
            kickoffUtc={intel.match.kickoff}
          />

          {/* 5. Correct Score Heatmap & Rankings */}
          <CorrectScoreGrid
            correctScore={intel.correct_score}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />

          {/* 8. Market Comparison */}
          <MarketComparisonCard
            market={intel.market}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />

          {/* 12. Explanation Breakdown */}
          <ExplanationSection explanation={intel.explanation} />
        </div>
      )}

      {/* TAB 1B: Cross-Competition Match History & H2H */}
      {activeTab === 'h2h' && (
        <div className="space-y-6">
          {h2hLoading || !h2hData ? (
            <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-6">
              <LoadingSpinner label={`Fetching League, Cup & Continental H2H for ${homeName} vs ${awayName}...`} />
            </div>
          ) : (
            <CrossCompHistoryAndH2H data={h2hData} />
          )}
        </div>
      )}

      {/* TAB 1C: League Table, Home/Away Splits & Recent Matches */}
      {activeTab === 'table' && (
        <div className="space-y-6">
          {ctxLoading || !footballCtx ? (
            <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-6">
              <LoadingSpinner label={`Loading ${intel.match.competition?.name || 'League'} Table & Home/Away Splits...`} />
            </div>
          ) : (
            <>
              {/* Home & Away Split Stats */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#2A2A32] bg-[#141417] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#C2FF38]">{homeName} · Home Form</span>
                    <span className="text-xs font-mono text-slate-300">{footballCtx.home_splits.ppg} PPG</span>
                  </div>
                  <div className="grid grid-cols-5 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">P</div><div className="font-bold text-white">{footballCtx.home_splits.played}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">W</div><div className="font-bold text-[#C2FF38]">{footballCtx.home_splits.won}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">D</div><div className="font-bold text-amber-300">{footballCtx.home_splits.drawn}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">L</div><div className="font-bold text-rose-400">{footballCtx.home_splits.lost}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">GF:GA</div><div className="font-bold text-slate-200">{footballCtx.home_splits.gf}:{footballCtx.home_splits.ga}</div></div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#2A2A32] bg-[#141417] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-400">{awayName} · Away Form</span>
                    <span className="text-xs font-mono text-slate-300">{footballCtx.away_splits.ppg} PPG</span>
                  </div>
                  <div className="grid grid-cols-5 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">P</div><div className="font-bold text-white">{footballCtx.away_splits.played}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">W</div><div className="font-bold text-[#C2FF38]">{footballCtx.away_splits.won}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">D</div><div className="font-bold text-amber-300">{footballCtx.away_splits.drawn}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">L</div><div className="font-bold text-rose-400">{footballCtx.away_splits.lost}</div></div>
                    <div className="rounded-lg bg-[#0e121b] p-2"><div className="text-[10px] text-slate-400">GF:GA</div><div className="font-bold text-slate-200">{footballCtx.away_splits.gf}:{footballCtx.away_splits.ga}</div></div>
                  </div>
                </div>
              </div>

              {/* Recent Matches History */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { title: `${homeName} Recent Matches`, rows: footballCtx.recent_home, color: 'text-[#C2FF38]' },
                  { title: `${awayName} Recent Matches`, rows: footballCtx.recent_away, color: 'text-sky-400' },
                ].map((side) => (
                  <div key={side.title} className="rounded-xl border border-[#2A2A32] bg-[#141417] p-4 space-y-2.5">
                    <h3 className={`text-xs font-bold ${side.color}`}>{side.title}</h3>
                    {side.rows.length === 0 ? (
                      <p className="text-xs text-slate-400">No recent matches recorded.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {side.rows.map((r) => (
                          <div key={r.match_id} className="flex items-center justify-between text-xs bg-[#0e121b] border border-[#2A2A32] rounded-lg px-3 py-1.5">
                            <div className="min-w-0 truncate">
                              <span className="font-mono text-slate-400 mr-1.5">[{r.venue}]</span>
                              <span className="text-slate-100 font-medium">{r.opponent}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-slate-200">{r.score}</span>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${r.result === 'W' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : r.result === 'D' ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-400'}`}>
                                {r.result}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* League Standings Table */}
              <div className="rounded-xl border border-[#2A2A32] bg-[#141417] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#2A2A32] flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">{footballCtx.league.name} · League Table</h3>
                  <span className="text-[11px] text-slate-400">{footballCtx.league_table.length} clubs</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#2A2A32] text-[10px] uppercase text-slate-400 bg-[#111520]">
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">Club</th>
                        <th className="py-2 px-2 text-center">P</th>
                        <th className="py-2 px-2 text-center">W</th>
                        <th className="py-2 px-2 text-center">D</th>
                        <th className="py-2 px-2 text-center">L</th>
                        <th className="py-2 px-2 text-center">GD</th>
                        <th className="py-2 px-3 text-right">Pts</th>
                        <th className="py-2 px-3">Form</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a2030]">
                      {footballCtx.league_table.map((row) => (
                        <tr
                          key={row.team_id}
                          className={row.is_home_team ? 'bg-[#C2FF38]/10' : row.is_away_team ? 'bg-sky-500/10' : ''}
                        >
                          <td className="py-2 px-3 font-mono text-slate-400">{row.rank}</td>
                          <td className="py-2 px-3 font-semibold text-white whitespace-nowrap">
                            <Link to={`/teams/${row.team_id}`} className="hover:text-[#C2FF38] hover:underline transition-colors">
                              {row.team_name}
                            </Link>
                          </td>
                          <td className="py-2 px-2 text-center font-mono text-slate-300">{row.played}</td>
                          <td className="py-2 px-2 text-center font-mono text-[#C2FF38]">{row.won}</td>
                          <td className="py-2 px-2 text-center font-mono text-amber-300">{row.drawn}</td>
                          <td className="py-2 px-2 text-center font-mono text-rose-400">{row.lost}</td>
                          <td className="py-2 px-2 text-center font-mono text-slate-300">{row.gd >= 0 ? `+${row.gd}` : row.gd}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#C2FF38]">{row.points}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-300">{row.form_l5}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB: Match Results vs Model (Original Data vs Engine & MiroFish) */}
      {activeTab === 'comparison' && (
        <div className="space-y-6">
          <MatchStatComparisonCard
            comparison={statComparison}
            isLoading={comparisonLoading}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />
          <TacticalDiagnosticsCard
            diagnostics={tacticalDiagnostics}
            isLoading={tacticalLoading}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />
        </div>
      )}

      {/* TAB 2: Simulations & Scenario Analysis */}
      {activeTab === 'analysis' && (
        <div className="space-y-6">
          {/* 11. MiroFish Qualitative Simulation */}
          <MiroFishSection mirofish={intel.mirofish} matchId={idNum} temporalMode={temporalMode} />

          {/* 9. Scenario Sensitivity Analysis */}
          {intel.scenarios?.length > 0 && (
            <ScenarioAnalysisCard
              scenarios={intel.scenarios}
              homeTeamName={homeName}
              awayTeamName={awayName}
            />
          )}

          {/* 10. Historical Analogues */}
          <HistoricalAnaloguesCard analogues={intel.analogues} />

          {/* 7. Model Agreement Matrix */}
          <ModelAgreementTable
            disagreement={intel.model_disagreement}
            homeTeamName={homeName}
            awayTeamName={awayName}
          />

          {/* 6. Uncertainty Diagnostics */}
          <UncertaintySection
            uncertainty={intel.uncertainty}
            temporalQuality={intel.temporal_quality}
          />
        </div>
      )}

      {/* TAB 3: Audit, Provenance & Telemetry */}
      {activeTab === 'telemetry' && (
        <div className="space-y-6">
          {/* 14. Pre-Match Prediction Execution (Phase 26) */}
          <PredictionExecutionSection
            execution={execution}
            isLoading={executionLoading}
          />

          {/* 15. Post-Match Evaluation (Phase 27, completed matches only) */}
          <EvaluationSection
            evaluation={matchEvaluation}
            isLoading={evaluationLoading}
            predictedHome={intel.core_prediction?.home}
            predictedDraw={intel.core_prediction?.draw}
            predictedAway={intel.core_prediction?.away}
          />

          {/* 13. Data Quality & Feature Telemetry */}
          <DataQualitySection
            dataQuality={intel.data_quality}
            temporalQuality={intel.temporal_quality}
          />

          {/* 13b. System Ingestion & Calibration Notices (Auditing) */}
          {intel.warnings?.length > 0 && (
            <WarningsSection warnings={intel.warnings} defaultOpen={false} />
          )}

          {/* 16. Cryptographic Provenance */}
          <ProvenanceSection provenance={intel.provenance} rawJson={intel} />
        </div>
      )}
    </div>
  );
};
