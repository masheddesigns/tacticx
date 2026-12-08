/**
 * TacticX API Canonical TypeScript Definitions
 * Directly maps to Phase 17 Match Intelligence & Phase 18-20 Backend Contracts.
 * No calculated or synthesized fields allowed.
 */

export interface PaginatedMeta {
  page: number;
  page_size: number;
  total: number;
}

export interface MatchListItem {
  id: number;
  league_id?: number | null;
  home_team_id?: number | null;
  away_team_id?: number | null;
  home_team_name?: string | null;
  away_team_name?: string | null;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  kickoff_at?: string | null;
  status: string;
  minute?: number | null;
  home_score?: number | null;
  away_score?: number | null;
  canonical_season?: string;
  prediction_eligible?: boolean;
  league_code?: string | null;
  league_name?: string | null;
}

export interface PaginatedMatchesResponse {
  data: MatchListItem[];
  meta: PaginatedMeta;
  season?: string;
}

export interface DailyProjectedStats {
  corners_total?: number;
  corners_home?: number;
  corners_away?: number;
  cards_total?: number;
  shots_on_target?: number;
}

export interface DailyPredictionPick {
  match_id: number;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  fixture: string;
  league: string;
  league_code: string;
  pick: string;
  market: string;
  probability: number;
  odds: number;
  confidence: 'VERY HIGH' | 'HIGH' | 'MEDIUM';
  kickoff_at?: string | null;
  projected_stats?: DailyProjectedStats;
  status?: 'WON' | 'LOST' | 'VOID' | 'LIVE' | 'PENDING';
  ev_edge?: string;
  devig_prob?: number;
  notes?: string;
}

export interface DailyPredictionSlip {
  rank?: number;
  ai_score?: number;
  ev_edge?: string;
  recommended_stake?: string;
  kelly_fraction?: number;
  risk_level?: 'LOW' | 'BALANCED' | 'HIGH_YIELD';
  outcome_status?: 'WON' | 'LOST' | 'VOID' | 'LIVE' | 'PENDING';
  unit_pnl?: string;
  stake_units?: number;
  clv_pct?: number | null;
  source_tag?: string;
  signals?: string[];
  is_single_match?: boolean;
  title: string;
  type: 'banker' | 'accumulator' | 'corners_cards' | 'goals' | 'value' | 'mega' | 'single_match' | string;
  badge: string;
  description: string;
  total_odds: number;
  win_probability: number;
  selections_count: number;
  picks: DailyPredictionPick[];
}

export interface RankedPredictionOutcome {
  pick: string;
  market: string;
  probability: number;
  odds: number;
  confidence: 'VERY HIGH' | 'HIGH' | 'MEDIUM';
  category: 'BANKER' | 'VALUE' | 'GOALS' | 'SAFETY' | 'MATCH_WINNER';
  badge: string;
  ev_edge: string;
  ai_score: number;
  recommended_stake?: string;
  status: 'WON' | 'LOST' | 'VOID' | 'LIVE' | 'PENDING';
}

export interface ProbableMatchEvent {
  event: string;
  market: string;
  probability: number;
}

export interface TopScorelineItem {
  score: string;
  probability: number;
}

export interface DailyRankedPrediction {
  rank: number;
  is_nap_of_the_day?: boolean;
  match_id: number;
  fixture: string;
  home_team: string;
  away_team: string;
  league_code: string;
  league_name: string;
  league_flag: string;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  kickoff_at?: string | null;
  status: string;
  home_score?: number | null;
  away_score?: number | null;
  best_outcome: RankedPredictionOutcome;
  alternative_outcomes: RankedPredictionOutcome[];
  top_probable_events?: ProbableMatchEvent[];
  top_scorelines?: TopScorelineItem[];
  projected_score: string;
  projected_stats?: DailyProjectedStats;
  ai_insight: string;
  sort_score: number;
}

export interface TeamListItem {
  id: number;
  name: string;
  short_name?: string | null;
  logo_url?: string | null;
  league_code: string;
  league_name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  ppg: number;
  avg_scored: number;
  avg_conceded: number;
  form: string[];
  over_2_5_pct: number;
  btts_pct: number;
  clean_sheet_pct: number;
  avg_corners_for?: number | null;
  avg_yellow_cards?: number | null;
  next_match?: {
    match_id: number;
    kickoff_at?: string | null;
    league_code: string;
    league_name: string;
    venue: string;
    opponent_name: string;
    status: string;
  } | null;
}

export interface TeamProfileResponse {
  team: {
    id: number;
    name: string;
    short_name?: string | null;
    logo_url?: string | null;
    league_code: string;
    league_name: string;
  };
  summary: {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    points: number;
    ppg: number;
    goals_for: number;
    goals_against: number;
    avg_scored: number;
    avg_conceded: number;
    form: string[];
  };
  splits: {
    home: { played: number; wins: number; avg_scored: number; avg_conceded: number };
    away: { played: number; wins: number; avg_scored: number; avg_conceded: number };
  };
  probabilities_and_trends: {
    clean_sheet_pct: number;
    failed_to_score_pct: number;
    btts_pct: number;
    over_1_5_pct: number;
    over_2_5_pct: number;
    under_2_5_pct: number;
    first_half_goal_pct?: number | null;
    second_half_goal_pct?: number | null;
    late_goal_75_pct?: number | null;
  };
  situational_stats: {
    avg_corners_for?: number | null;
    avg_corners_against?: number | null;
    avg_shots?: number | null;
    avg_shots_on_target?: number | null;
    avg_possession?: number | null;
    avg_yellow_cards?: number | null;
    avg_fouls?: number | null;
    stats_sample_size: number;
  };
  recent_matches: Array<{
    match_id: number;
    kickoff_at?: string | null;
    league_code: string;
    league_name: string;
    venue: 'HOME' | 'AWAY';
    opponent_id?: number | null;
    opponent_name: string;
    opponent_logo?: string | null;
    team_goals: number;
    opponent_goals: number;
    scoreline: string;
    result: 'W' | 'D' | 'L';
    corners_for?: number | null;
    corners_against?: number | null;
    shots_total?: number | null;
    shots_on_target?: number | null;
    possession?: number | null;
    yellow_cards?: number | null;
  }>;
  upcoming_matches: Array<{
    match_id: number;
    kickoff_at?: string | null;
    league_code: string;
    league_name: string;
    venue: 'HOME' | 'AWAY';
    opponent_id?: number | null;
    opponent_name: string;
    opponent_logo?: string | null;
    status: string;
  }>;
}

export interface DailySlipsResponse {
  date: string;
  total_matches: number;
  upcoming_count?: number;
  settled_count?: number;
  ranked_predictions?: DailyRankedPrediction[];
  settled_predictions_today?: DailyRankedPrediction[];
  slips: DailyPredictionSlip[];
}

export interface HistoricalPredictionItem {
  match_id: number;
  fixture: string;
  home_team: string;
  away_team: string;
  league_code: string;
  league_name: string;
  league_flag: string;
  kickoff_at?: string | null;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  final_score: string;
  home_score: number;
  away_score: number;
  pick: string;
  market: string;
  odds: number;
  probability: number;
  confidence: string;
  category: string;
  outcome_status: 'WON' | 'LOST' | 'VOID' | string;
  is_correct: boolean;
  unit_return: string;
  unit_pnl: number;
  audit_note: string;
  date?: string;
}

export interface HistoricalSlipPick {
  match_id: number;
  fixture: string;
  home_team: string;
  away_team: string;
  league_code: string;
  league_name: string;
  league_flag: string;
  pick: string;
  market: string;
  odds: number;
  probability: number;
  home_team_logo?: string | null;
  away_team_logo?: string | null;
  final_score: string;
  status: 'WON' | 'LOST' | 'VOID' | string;
  audit_note: string;
}

export interface HistoricalSlipItem {
  id: string;
  title: string;
  type: string;
  badge: string;
  description: string;
  date: string;
  total_odds: number;
  win_probability: number;
  selections_count: number;
  outcome_status: 'WON' | 'LOST' | 'VOID' | string;
  unit_return: string;
  unit_pnl: number;
  audit_note: string;
  picks: HistoricalSlipPick[];
}

export interface PredictionHistorySummary {
  total_predictions: number;
  won_count: number;
  lost_count: number;
  win_rate: number;
  total_units: string;
  net_units_num: number;
  roi_pct: number;
  avg_odds: number;
  banker_win_rate: number;
  total_slips?: number;
  slips_won?: number;
  slips_lost?: number;
  slips_win_rate?: number;
  slips_net_units?: string;
}

export interface PredictionHistoryResponse {
  summary: PredictionHistorySummary;
  history: HistoricalPredictionItem[];
  historical_slips?: HistoricalSlipItem[];
  available_dates?: string[];
  selected_date?: string;
  days: number;
  league_filter?: string | null;
  outcome_filter?: string;
}

export interface LeagueItem {
  id: number;
  code: string;
  name: string;
  country?: string | null;
  season: string;
}

export interface LeaguesResponse {
  data: LeagueItem[];
}

export interface MatchTeam {
  team_id?: number | null;
  name?: string | null;
}

export interface MatchCompetition {
  league_id?: number | null;
  code?: string | null;
  name?: string | null;
}

export interface MatchSourceMapping {
  source: string;
  source_match_id: string;
}

export interface MatchSection {
  match_id: number;
  home_team: MatchTeam;
  away_team: MatchTeam;
  competition: MatchCompetition;
  season: string;
  kickoff: string;
  venue?: string | null;
  status: string;
  sources: MatchSourceMapping[];
}

export interface CutoffSection {
  cutoff: string;
  cutoff_policy: string;
  prediction_as_of: string;
  market_as_of?: string | null;
  temporal_quality: 'strict' | 'estimated' | 'unknown' | string;
  has_estimated_timing: boolean;
  has_unknown_timing: boolean;
}

export interface ExpectedGoalsSection {
  home_lambda?: number | null;
  away_lambda?: number | null;
  total_lambda?: number | null;
  [key: string]: any;
}

export interface CorePredictionSection {
  home?: number | null;
  draw?: number | null;
  away?: number | null;
  expected_goals?: {
    home?: number | null;
    away?: number | null;
  };
  model_version?: string;
  prediction_mode?: string;
  calibration_state?: string;
  dataset_version?: string;
  feature_version?: string;
  prediction_snapshot?: {
    prediction_id?: number | null;
    hash?: string;
  };
}

export interface DerivedMarketsSection {
  one_x_two?: {
    home?: number | null;
    draw?: number | null;
    away?: number | null;
  };
  double_chance?: {
    '1x'?: number | null;
    'x2'?: number | null;
    '12'?: number | null;
    [key: string]: number | null | undefined;
  };
  totals?: Record<string, number>;
  btts?: {
    yes?: number | null;
    no?: number | null;
  };
  team_totals?: {
    status?: string;
    home?: Record<string, number>;
    away?: Record<string, number>;
  };
  asian_handicap?: {
    status?: string;
    home?: Record<string, number>;
    away?: Record<string, number>;
  };
}

export interface TeamStatBreakdown {
  corners: number;
  shots_total: number;
  shots_on_target: number;
  yellow_cards: number;
  red_cards: number;
}

export interface SituationMarketItem {
  market_name: string;
  category: 'corners' | 'shots' | 'cards' | string;
  probability: number;
  decimal_odds: number;
  description: string;
}

export interface StatProjectionsResponse {
  match_id: number;
  home_team: string;
  away_team: string;
  team_projections: {
    home: TeamStatBreakdown;
    away: TeamStatBreakdown;
  };
  combined_projections: {
    corners_total: number;
    shots_total: number;
    shots_on_target: number;
    yellow_cards_total: number;
    red_cards_total: number;
  };
  situation_markets: SituationMarketItem[];
}

export interface CorrectScoreEntry {
  score: string;
  probability: number;
}

export interface CorrectScoreSection {
  distribution?: Record<string, number>;
  top_n?: CorrectScoreEntry[];
  required_16_mass?: number | null;
  tail_mass?: number | null;
  probability_sum?: number | null;
}

export interface UncertaintySection {
  predictive_entropy?: number | null;
  top_probability?: number | null;
  probability_margin?: number | null;
  model_disagreement?: any;
  data_completeness?: {
    home_history?: number;
    away_history?: number;
    home_xg_history?: number;
    away_xg_history?: number;
    xg_available?: boolean;
  };
  note?: string;
}

export interface ModelDisagreementMember {
  status?: string;
  version?: string;
  home?: number | null;
  draw?: number | null;
  away?: number | null;
  notes?: string[];
}

export interface ModelDisagreementOutcomeStats {
  mean?: number;
  std?: number;
  min?: number;
  max?: number;
  range?: number;
  n_members?: number;
  members?: string[];
}

export interface ModelDisagreementSection {
  members?: Record<string, ModelDisagreementMember>;
  per_outcome?: Record<string, ModelDisagreementOutcomeStats>;
  label?: string;
}

export interface DataQualitySection {
  completeness?: {
    feature_count?: number;
    available?: number;
    missing?: number;
  };
  coverage?: {
    xg_available?: boolean;
    event_data_available?: boolean;
    lineup_data_available?: boolean;
    market_available?: boolean;
  };
  source_count?: number;
  missing_families?: string[];
  conflicts?: any[];
}

export interface TemporalQualitySection {
  strict?: string[];
  estimated?: string[];
  unknown?: string[];
}

export interface OutcomeDivergence {
  model?: number;
  market?: number;
  absolute_difference?: number;
  magnitude?: string;
}

export interface MarketDivergence {
  per_outcome?: Record<string, OutcomeDivergence>;
  overall?: string;
  peak_absolute_difference?: number;
  thresholds?: {
    moderate?: number;
    large?: number;
  };
  note?: string;
}

export interface MarketSection {
  available_markets?: string[];
  bookmaker_count?: number;
  consensus?: {
    home?: number | null;
    draw?: number | null;
    away?: number | null;
  };
  model_probabilities?: {
    home?: number | null;
    draw?: number | null;
    away?: number | null;
  };
  divergence?: MarketDivergence;
  movement?: any;
  market_timing?: string | null;
  closing_used?: boolean;
  overround?: number | null;
  market_status?: string;
}

export interface AnalogueMatch {
  match_id: number;
  kickoff_at: string;
  home_team_id: number;
  away_team_id: number;
  actual: string;
  home_score: number;
  away_score: number;
  distance: number;
  similarity: number;
}

export interface AnaloguesSection {
  status?: string;
  analogues?: AnalogueMatch[];
  outcome_distribution?: {
    n: number;
    home: number;
    draw: number;
    away: number;
    note?: string;
  };
  methodology?: string;
  provenance?: any;
}

export interface ScenarioParameters {
  kind: string;
  home_mult: number;
  away_mult: number;
  description: string;
  calculation_version?: string;
}

export interface ScenarioItem {
  name: string;
  parameters: ScenarioParameters;
  probabilities: {
    home: number;
    draw: number;
    away: number;
  };
  goals: {
    home_lambda: number;
    away_lambda: number;
    total_lambda: number;
  };
  markets: Record<string, number>;
  score_top: CorrectScoreEntry[];
  difference_from_baseline?: {
    probabilities?: {
      home: number;
      draw: number;
      away: number;
    };
    goals?: {
      home_lambda: number;
      away_lambda: number;
      total_lambda: number;
    };
    markets?: Record<string, number>;
  };
  label?: string;
}

export interface MirofishSection {
  status: string; // 'unavailable' | 'ok' | 'error'
  provider: string;
  contract_version: string;
  scenarios: any[];
  provenance: any;
  reason?: string;
  error?: string;
}

export interface ExplanationFactor {
  factor: string;
  statement: string;
  source: string;
}

export interface ExplanationSection {
  headline?: string;
  factors?: ExplanationFactor[];
  elo?: any;
  poisson?: any;
  xg?: any;
  features?: any;
  model_disagreement_note?: string;
  provenance?: any;
}

export interface WarningItem {
  code: string;
  severity: string; // 'info' | 'warning' | 'error'
  detail?: string;
  message: string;
  evidence?: any;
}

export interface ProvenanceSection {
  match_id: number;
  cutoff: string;
  prediction_snapshot: any;
  model_version: string;
  feature_version: string;
  dataset_version: string;
  intelligence_snapshot: any;
  scenario_version: string;
  mirofish_contract_version: string;
  mirofish_provider: string;
  request_hash: string;
  response_hash: string;
  generated_at: string;
}

export interface MatchIntelligence {
  schema_version: string;
  match: MatchSection;
  cutoff: CutoffSection;
  core_prediction: CorePredictionSection;
  derived_markets: DerivedMarketsSection;
  expected_goals: ExpectedGoalsSection;
  correct_score: CorrectScoreSection;
  uncertainty: UncertaintySection;
  model_disagreement: ModelDisagreementSection;
  data_quality: DataQualitySection;
  temporal_quality: TemporalQualitySection;
  market: MarketSection;
  analogues: AnaloguesSection;
  scenarios: ScenarioItem[];
  mirofish: MirofishSection;
  explanation: ExplanationSection;
  warnings: WarningItem[];
  provenance: ProvenanceSection;
}

// System Status & Provider Qualification Types
export interface SourceHealthInfo {
  state?: string;
  last_success?: string | null;
  last_failure?: string | null;
  consecutive_failures?: number;
  backoff_until?: string | null;
  quota_remaining?: number | null;
  last_observed_fixture?: string | null;
}

export interface SourceEntry {
  source_id: string;
  provider_type?: string;
  tier?: string;
  enabled: boolean;
  priority: number;
  qualification_status?: string;
  capabilities?: string[];
  health?: SourceHealthInfo;
}

export interface SourcesResponse {
  sources: SourceEntry[];
}

export interface AcquisitionStatusResponse {
  health: Record<string, SourceHealthInfo>;
  qualifications: Record<string, Array<{
    status: string;
    competition?: string;
    season?: string;
    fixture_count?: number;
    retrieved_at?: string;
  }>>;
  freshness: Record<string, string | null>;
  coverage: {
    as_of?: string;
    current_season?: string;
    leagues?: Record<string, any>;
    status?: string;
  };
  recent_runs: Array<{
    run_id: string;
    source: string;
    job?: string;
    status: string;
    started_at?: string | null;
    finished_at?: string | null;
    records_seen?: number;
    records_created?: number;
    records_updated?: number;
    records_rejected?: number;
    records_quarantined?: number;
    errors?: any;
  }>;
}

export interface JobRecord {
  id: number;
  job_id: string;
  job_type: string;
  source?: string | null;
  competition?: string | null;
  season?: string | null;
  requested_at?: string;
  started_at?: string;
  completed_at?: string;
  status: string;
  request_count?: number;
  success_count?: number;
  failure_count?: number;
  new_observations?: number;
  duplicate_observations?: number;
  new_matches?: number;
  updated_matches?: number;
  unresolved_identities?: number;
  conflicts?: number;
  duration_ms?: number;
  error_code?: string | null;
  dry_run?: boolean;
  trigger?: string;
  error_message?: string | null;
  details?: any;
}

export interface SchedulerDashboardResponse {
  as_of: string;
  sources: Record<string, {
    qualification: string;
    enabled: boolean;
    priority: number;
    health: SourceHealthInfo;
  }>;
  jobs: Record<string, {
    enabled: boolean;
    interval_seconds?: number;
    priority: number;
    last_run?: {
      job_id?: string | null;
      status?: string | null;
      completed_at?: string | null;
    } | null;
    running_count: number;
  }>;
  competitions: Record<string, {
    fixture_count: number;
    finished_count?: number;
    upcoming: number;
    odds_count?: number;
    latest_observation?: string | null;
  }>;
  locks: {
    total: number;
    active: number;
    stale: number;
  };
  recent_runs: Array<{
    job_id: string;
    job_type: string;
    competition?: string;
    status: string;
    duration_ms?: number;
    trigger?: string;
    completed_at?: string;
  }>;
}

export interface ReadyProbeResponse {
  status: 'ok' | 'degraded';
  checks: Record<string, string>;
}

export interface GateVerdict {
  passed: boolean;
  reasons: string[];
  status?: 'pass' | 'degraded' | 'fail';
  warnings?: string[];
}

export interface PreMatchReadinessResponse {
  match_id: number;
  competition: string;
  season: string;
  home_team_id: number;
  away_team_id: number;
  kickoff_at: string | null;
  cutoff: string;
  readiness_state: 'PREDICTION_READY' | 'READY_DEGRADED' | 'BLOCKED';
  eligible: boolean;
  mode: string;
  gate_verdicts: {
    gate1_structural: GateVerdict;
    gate2_reconciliation: GateVerdict;
    gate3_temporal: GateVerdict;
    gate4_features: GateVerdict;
  };
  blocking_reasons: string[];
  warnings: string[];
  missing_features: {
    core: string[];
    optional: string[];
  };
  evaluated_at: string;
  certificate?: {
    certificate_id: string;
    certificate_version: string;
    payload_hash: string;
    supersedes_certificate_id?: string | null;
    created_at?: string | null;
  };
}

export interface PreMatchReadinessSummaryResponse {
  season: string;
  operational_mode: string;
  /** Global provider state (ACTIVE if any competition is ACTIVE for this season) */
  provider_state: string;
  /** Per-competition provider activation state, scoped to provider × competition × season (Phase 25.1) */
  provider_activation_by_competition: Record<string, string>;
  fixture_count: number;
  reconciled_count: number;
  temporally_valid_count: number;
  quality_passed_count: number;
  prediction_ready_count: number;
  ready_degraded_count: number;
  blocked_count: number;
  blocking_reasons: Record<string, number>;
  checked_at: string;
}

/** 4-state duplicate detection result (Phase 25.1 FIX 2) */
export type DuplicateDetectionState =
  | 'NO_DUPLICATE'
  | 'DUPLICATE_CANDIDATE'      // proximity only — warning, not blocking
  | 'DUPLICATE_CONFIRMED'      // exact provider+provider_match_id collision — blocking
  | 'DUPLICATE_RESOLUTION_REQUIRED';  // both conditions — blocking

/** Phase 26: pre-match prediction execution status */
export type PredictionExecutionStatus =
  | 'NOT_GENERATED'
  | 'GENERATED'
  | 'DEGRADED'
  | 'BLOCKED';

export interface PredictionSnapshotSummary {
  prediction_id: string;
  prediction_version: number;
  model_id: string;
  model_version: string;
  cutoff_time?: string | null;
  readiness_state?: string | null;
  prediction_hash: string;
  created_at?: string | null;
}

export interface PredictionExecutionResult {
  executed?: boolean;
  blocked?: boolean;
  code?: string;
  reason?: string;
  details?: any;
  cache_hit?: boolean;
  prediction_id?: string;
  match_id?: number;
  prediction_version?: number;
  model_id?: string;
  model_version?: string;
  prediction_mode?: string;
  cutoff_time?: string | null;
  kickoff_time?: string | null;
  readiness_certificate_id?: string | null;
  readiness_certificate_hash?: string | null;
  readiness_state?: string | null;
  feature_snapshot_id?: string | null;
  feature_snapshot_hash?: string | null;
  prediction_payload?: any;
  prediction_hash?: string | null;
  provenance?: any;
  created_at?: string | null;
}

export interface PredictionSnapshotsResponse {
  match_id: number;
  status: PredictionExecutionStatus;
  prediction_count: number;
  latest?: PredictionExecutionResult | null;
  latest_certificate_id?: string | null;
  latest_readiness_state?: string | null;
  snapshots: PredictionSnapshotSummary[];
}

/** Phase 27: prediction evaluation */
export interface EvaluationMetrics {
  actual_result?: string;
  actual_home_goals?: number;
  actual_away_goals?: number;
  accuracy_1x2?: number;
  log_loss_1x2?: number;
  brier_1x2?: number;
  home_goal_error?: number;
  away_goal_error?: number;
  goal_mae?: number;
  total_goal_error?: number;
  ou_1_5_accuracy?: number;
  ou_2_5_accuracy?: number;
  ou_3_5_accuracy?: number;
  btts_accuracy?: number;
  exact_score_hit?: number;
  [key: string]: any;
}

export interface OutcomeSnapshot {
  outcome_id: string;
  match_id: number;
  final_home_goals: number;
  final_away_goals: number;
  final_result: string;
  status: string;
  outcome_hash: string;
  supersedes_outcome_id?: string | null;
  created_at?: string | null;
}

export interface EvaluationRecord {
  evaluation_id: string;
  prediction_id: string;
  prediction_hash: string;
  outcome_snapshot_id: string;
  outcome_hash: string;
  model_id: string;
  model_version: string;
  actual_result: string;
  actual_home_goals: number;
  actual_away_goals: number;
  metrics: EvaluationMetrics;
  evaluation_version: number;
  created_at?: string | null;
}

export interface MatchEvaluationResponse {
  match_id: number;
  match_status: string;
  final_score: { home?: number | null; away?: number | null };
  outcome_eligible: boolean;
  outcome_eligibility_code: string;
  outcome?: OutcomeSnapshot | null;
  prediction_count: number;
  evaluation_count: number;
  evaluations: EvaluationRecord[];
}

export interface EvaluationsSummaryResponse {
  filters: Record<string, any>;
  evaluation_period: { from?: string | null; to?: string | null };
  metrics: Record<string, any>;
}

export interface CalibrationResponse {
  n_bins: number;
  sample_count: number;
  filters: Record<string, any>;
  per_outcome: Record<string, any>;
}

export interface DriftResponse {
  recent_n_requested: number;
  recent_sample: number;
  baseline_sample: number;
  sufficient_sample: boolean;
  min_sample: number;
  recent_means: Record<string, any>;
  baseline_means: Record<string, any>;
  differences_recent_minus_baseline: Record<string, any>;
}

/** Phase 29: controlled research pipeline */
export interface ResearchCandidate {
  candidate_id: string;
  name: string;
  version: string;
  description?: string;
  hypothesis?: string;
  feature_set?: any;
  model_family?: string;
  hyperparameters?: any;
  declared_inputs?: any;
  code_hash?: string;
  status: string;
  supersedes_candidate_id?: string | null;
  created_at?: string | null;
}

export interface ResearchDataset {
  dataset_id: string;
  dataset_version: string;
  feature_version: string;
  cutoff_policy: string;
  observation_count: number;
  train_period?: any;
  validation_period?: any;
  test_period?: any;
  dataset_hash: string;
  created_at?: string | null;
}

export interface ResearchExperiment {
  experiment_id: string;
  candidate_id: string;
  candidate_version: string;
  dataset_id: string;
  dataset_hash: string;
  baseline_model_id: string;
  baseline_metrics?: any;
  candidate_metrics?: any;
  comparison?: any;
  uncertainty?: any;
  calibration?: any;
  leakage_status: string;
  evidence_state: string;
  reproducibility?: any;
  execution_metadata?: any;
  result_hash: string;
  rerun?: boolean;
  created_at?: string | null;
}

/** Phase 30: model governance */
export interface GovernanceArtifact {
  artifact_id: string;
  model_id: string;
  model_version: string;
  candidate_id?: string | null;
  experiment_id?: string | null;
  dataset_id?: string | null;
  dataset_hash?: string | null;
  config_fingerprint?: any;
  feature_contract?: string;
  prediction_mode?: string;
  lifecycle_state: string;
  artifact_hash: string;
  created_at?: string | null;
}

export interface ChampionView {
  role: string;
  competition?: string | null;
  season?: string | null;
  prediction_mode: string;
  artifact: GovernanceArtifact;
  registry_id: number;
  bound_at?: string | null;
}

export interface PromotionRequest {
  request_id: string;
  candidate_artifact_id: string;
  validation_id: string;
  champion_artifact_id: string;
  deployment_mode: string;
  requester: string;
  reason: string;
  state: string;
  created_at?: string | null;
}

export interface GovernanceEvent {
  event_id: string;
  artifact_id?: string | null;
  from_state: string;
  to_state: string;
  actor: string;
  reason: string;
  created_at?: string | null;
}

/** Phase 32: champion/challenger shadow */
export interface ShadowRecord {
  shadow_id: string;
  match_id: number;
  challenger_artifact_id: string;
  champion_artifact_id: string;
  cutoff?: string | null;
  feature_snapshot_id?: string | null;
  feature_snapshot_hash?: string | null;
  production_prediction_id?: string | null;
  shadow_execution_key?: string | null;
  evaluation_state?: string | null;
  champion_output_hash?: string | null;
  challenger_output_hash?: string | null;
  created_at?: string | null;
}

export interface ShadowEvaluation {
  evaluation_id: string;
  shadow_id: string;
  match_id: number;
  challenger_artifact_id: string;
  champion_artifact_id: string;
  outcome_snapshot_id: string;
  outcome_hash: string;
  champion_metrics?: any;
  challenger_metrics?: any;
  differences?: any;
  created_at?: string | null;
}

/** Phase 33: real-world performance evidence */
export interface EvidenceCohort {
  cohort_id: string;
  champion_artifact_id?: string | null;
  challenger_artifact_id?: string | null;
  competitions?: any;
  seasons?: any;
  cohort_hash: string;
  created_at?: string | null;
}

export interface EvidenceSnapshot {
  snapshot_id: string;
  cohort_id: string;
  cohort_hash: string;
  calculation_version: string;
  observation_count: number;
  paired_count: number;
  excluded_count: number;
  champion_metrics?: any;
  challenger_metrics?: any;
  differences?: any;
  uncertainty?: any;
  calibration?: any;
  data_quality?: any;
  temporal_audit?: any;
  evidence_state: string;
  snapshot_hash: string;
  rerun?: boolean;
  created_at?: string | null;
}

export interface EvidenceStatus {
  state: string;
  champion_evaluations: number;
  challenger_evaluations: number;
  paired_observations: number;
  real_shadow_predictions: number;
  synthetic_observations: number;
  evidence_snapshots: number;
}

/** Phase 34: controlled candidate validation */
export interface ValidationRule {
  rule_id: string;
  state: string;
  result: boolean;
  explanation: string;
  measured_value?: any;
  required_value?: any;
  evidence_reference?: string | null;
}

export interface CandidateValidation {
  validation_id: string;
  candidate_artifact_id: string;
  champion_artifact_id: string;
  evidence_snapshot_id: string;
  evidence_snapshot_hash: string;
  validation_config_id: string;
  validation_config_version: string;
  validation_state: string;
  evidence_state?: string | null;
  rule_results?: any;
  performance_summary?: any;
  uncertainty_summary?: any;
  data_quality_summary?: any;
  temporal_summary?: any;
  compatibility_summary?: any;
  operational_summary?: any;
  blocking_reasons?: any;
  warnings?: any;
  validation_hash: string;
  rerun?: boolean;
  created_at?: string | null;
}

export interface ComparisonItem {
  category: string;
  metric: string;
  actual: string;
  engine_predicted: string;
  probability_pct?: number;
  decimal_odds?: number;
  user_choice?: string;
  recommendation?: 'HIGH_CONFIDENCE' | 'LEAN_YES' | 'TOSS_UP' | 'LEAN_NO' | string;
  mirofish_predicted?: string;
  status: 'HIT' | 'MISS' | 'CLOSE' | 'PENDING' | 'AWAITING_SYNC';
  delta?: string;
  notes?: string;
}


export interface MatchStatComparisonResponse {
  match_id: number;
  is_finished: boolean;
  is_live?: boolean;
  has_score: boolean;

  home_team: { id?: number; name: string };
  away_team: { id?: number; name: string };
  actual_score?: { home: number; away: number } | null;
  actual_possession?: { home?: string; away?: string } | null;
  detailed_stats?: {
    possession?: { home?: string | number | null; away?: string | number | null } | null;
    shots_total?: { home?: number | null; away?: number | null } | null;
    shots_on_target?: { home?: number | null; away?: number | null } | null;
    corners?: { home?: number | null; away?: number | null } | null;
    fouls?: { home?: number | null; away?: number | null } | null;
    yellow_cards?: { home?: number | null; away?: number | null } | null;
    red_cards?: { home?: number | null; away?: number | null } | null;
  } | null;
  accuracy_summary: {
    total_evaluated: number;
    correct_hits: number;
    accuracy_percentage: number | null;
    brier_score?: number | null;
    grade: string;
  };
  mirofish_summary: {
    status: string;
    narrative?: string | null;
    scenarios_count: number;
  };
  comparisons: ComparisonItem[];
}

export interface SportCatalogItem {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'coming_soon';
  route: string;
  formats: string[];
  description: string;
}

export interface CricketTournament {
  id: string;
  espn_league_id: string;
  name: string;
  short_name: string;
  scope: 'international' | 'domestic';
  format: 'TEST' | 'ODI' | 'T20' | 'MULTI';
  region: string;
}

export interface CricketTeamSide {
  name: string;
  short_name: string;
  logo: string;
  score: string;
  winner: boolean;
  form_l5?: string;
}

export interface CricketMarketOdds {
  home_odds: number;
  away_odds: number;
  draw_odds?: number | null;
  shin_home_prob: number;
  shin_away_prob: number;
  shin_draw_prob: number;
  bookmakers_count: number;
  bookmakers_sample: string[];
}

export interface CricketMatchIntelligence {
  home_win_prob: number;
  away_win_prob: number;
  draw_prob: number;
  projected_total: string;
  tactical_edge: string;
  model_basis: string;
  model_agreement?: number;
  resource_pct?: number | null;
  h2h_summary?: string;
  market_odds?: CricketMarketOdds | null;
}

export interface CricketMatch {
  event_id: string;
  name: string;
  start_time_utc: string;
  status: 'LIVE' | 'SCHEDULED' | 'FINISHED';
  status_detail: string;
  status_summary: string;
  format: 'TEST' | 'ODI' | 'T20' | 'T10';
  format_label: string;
  scope: 'international' | 'domestic';
  is_major_domestic: boolean;
  league: {
    id: string;
    name: string;
    abbreviation: string;
  };
  venue: {
    name: string;
    city: string;
    country: string;
  };
  home_team: CricketTeamSide;
  away_team: CricketTeamSide;
  intelligence: CricketMatchIntelligence;
}

export interface CricketHistoryItem {
  event_id: string;
  league: string;
  format: string;
  home_team: string;
  away_team: string;
  status: string;
  winner: string;
  start_time_utc: string;
}

export interface CricketMatchDetail extends CricketMatch {
  venue_profile?: {
    pitch_label: string;
    par_delta: number;
  };
  h2h_matches?: CricketHistoryItem[];
  home_recent_matches?: CricketHistoryItem[];
  away_recent_matches?: CricketHistoryItem[];
  home_splits?: { played: number; won: number; lost: number; win_pct: number };
  away_splits?: { played: number; won: number; lost: number; win_pct: number };
  league_table?: {
    rank: number;
    team_name: string;
    played: number;
    won: number;
    lost: number;
    points: number;
    is_home_team: boolean;
    is_away_team: boolean;
  }[];
  micromarkets?: {
    phase_now: string;
    top_recommendations?: {
      market: string;
      pick: string;
      prob: number;
      odds: number;
      confidence: string;
      reason: string;
      slip_key: string;
    }[];
    over_runs: {
      expected_runs: number;
      line: number;
      over_prob: number;
      over_odds: number;
      under_prob: number;
      under_odds: number;
      lines?: {
        line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
      }[];
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    odd_even: {
      over_odd_prob: number;
      over_odd_odds: number;
      over_even_prob: number;
      over_even_odds: number;
      innings_odd_prob: number;
      innings_odd_odds?: number;
      innings_even_prob: number;
      innings_even_odds?: number;
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    next_wicket: {
      in_next_over_yes_prob?: number;
      in_next_over_yes_odds?: number;
      in_next_over_no_prob?: number;
      in_next_over_no_odds?: number;
      in_next_2_overs_prob: number;
      in_next_2_overs_odds: number;
      two_way?: { method: string; prob: number; odds: number }[];
      six_way?: { method: string; prob: number; odds: number }[];
      methods: { method: string; prob: number; odds: number }[];
      runs_before_dismissal?: {
        line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
        even_prob: number;
        even_odds: number;
        odd_prob: number;
        odd_odds: number;
      };
      recommendation?: {
        pick: string;
        side: string;
        timing_pick?: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    delivery_runs?: {
      exact: { outcome: string; prob: number; odds: number }[];
      totals: {
        line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
      }[];
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    innings_total_ladder?: {
      projected_total: number;
      lines: {
        line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
      }[];
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    match_total_runs?: {
      projected_total: number;
      line: number;
      over_prob: number;
      over_odds: number;
      under_prob: number;
      under_odds: number;
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        reason: string;
      };
    };
    team_innings_totals?: {
      home: {
        team: string;
        projected_total: number;
        main_line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
        lines: { line: number; over_prob: number; over_odds: number; under_prob: number; under_odds: number }[];
        sixes_line: number;
        sixes_over_prob: number;
        sixes_over_odds: number;
        sixes_under_prob: number;
        sixes_under_odds: number;
        recommendation?: {
          pick: string;
          side: string;
          confidence: string;
          prob: number;
          reason: string;
        };
      };
      away: {
        team: string;
        projected_total: number;
        main_line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
        lines: { line: number; over_prob: number; over_odds: number; under_prob: number; under_odds: number }[];
        sixes_line: number;
        sixes_over_prob: number;
        sixes_over_odds: number;
        sixes_under_prob: number;
        sixes_under_odds: number;
        recommendation?: {
          pick: string;
          side: string;
          confidence: string;
          prob: number;
          reason: string;
        };
      };
    };
    session_overs?: Record<string, {
      overs: number;
      is_upcoming?: boolean;
      expected_runs: number;
      line: number;
      over_prob: number;
      over_odds: number;
      under_prob: number;
      under_odds: number;
      lines?: {
        line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
      }[];
      odd_prob: number;
      odd_odds: number;
      even_prob: number;
      even_odds: number;
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    }>;
    boundaries: {
      sixes_line: number;
      over_sixes_prob: number;
      over_sixes_odds: number;
      under_sixes_prob: number;
      under_sixes_odds: number;
      next_over_four_yes_prob?: number;
      next_over_four_yes_odds?: number;
      next_over_four_no_prob?: number;
      next_over_four_no_odds?: number;
      next_over_six_yes_prob?: number;
      next_over_six_yes_odds?: number;
      next_over_six_no_prob?: number;
      next_over_six_no_odds?: number;
      total_fours_even_prob?: number;
      total_fours_even_odds?: number;
      total_sixes_even_prob?: number;
      total_sixes_even_odds?: number;
      total_extras_even_prob?: number;
      total_extras_even_odds?: number;
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    first_partnership?: {
      home_team: string;
      away_team: string;
      home_prob: number;
      home_odds: number;
      draw_prob: number;
      draw_odds: number;
      away_prob: number;
      away_odds: number;
      recommendation?: {
        pick: string;
        side: string;
        confidence: string;
        prob: number;
        odds: number;
        reason: string;
      };
    };
    prediction_context?: {
      pitch_label: string;
      venue_par_delta: number;
      home_record: { team: string; played: number; won: number; win_pct: number; form: string };
      away_record: { team: string; played: number; won: number; win_pct: number; form: string };
      h2h_record: { total: number; home_wins: number; away_wins: number };
      key_drivers: string[];
    };
    player_to_score: {
      player: string;
      current_score: string;
      market: string;
      expected_runs?: number;
      expected_fours?: number;
      expected_sixes?: number;
      expected_sr?: number;
      prob: number;
      odds: number;
      line?: number;
      over_prob?: number;
      over_odds?: number;
      under_prob?: number;
      under_odds?: number;
      even_prob?: number;
      even_odds?: number;
      odd_prob?: number;
      odd_odds?: number;
      caught_prob?: number;
      caught_odds?: number;
      not_caught_prob?: number;
      not_caught_odds?: number;
      recommendation?: {
        verdict: string;
        confidence: string;
        reason: string;
      };
    }[];
    bowler_projections?: {
      player: string;
      current_figures: string;
      expected_wickets: number;
      expected_economy: number;
      one_plus_prob: number;
      one_plus_odds: number;
      two_plus_prob: number;
      two_plus_odds: number;
      verdict: string;
      reason: string;
    }[];
    visualizations: {
      phases: { phase: string; rpo: number; wicket_risk: number }[];
      worm_series: { over: number; par_runs: number; projected_runs: number }[];
    };
  };
}

export interface FootballMatchContextResponse {
  match_id: number;
  league: { code: string; name: string };
  league_table: {
    rank: number;
    team_id: number;
    team_name: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    gd: number;
    points: number;
    form_l5: string;
    is_home_team: boolean;
    is_away_team: boolean;
  }[];
  home_splits: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    points: number;
    ppg: number;
  };
  away_splits: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gf: number;
    ga: number;
    points: number;
    ppg: number;
  };
  recent_home: {
    match_id: number;
    opponent: string;
    venue: string;
    score: string;
    result: string;
    league: string;
    date: string;
  }[];
  recent_away: {
    match_id: number;
    opponent: string;
    venue: string;
    score: string;
    result: string;
    league: string;
    date: string;
  }[];
  player_scoring?: {
    methodology: string;
    team_xg: {
      home_team: string;
      away_team: string;
      home_xg: number;
      away_xg: number;
      total_xg: number;
    };
    top_picks: FootballPlayerScoringEntry[];
    players: FootballPlayerScoringEntry[];
  };
  card_analytics?: FootballCardAnalytics;
}

export interface FootballPlayerBookingEntry {
  player: string;
  team: string;
  role: string;
  expected_fouls: number;
  yellow_prob: number;
  yellow_odds: number;
  red_prob: number;
  red_odds: number;
  verdict: string;
  reason: string;
}

export interface FootballCardAnalytics {
  methodology: string;
  summary: {
    home_team: string;
    away_team: string;
    home_yellow_xg: number;
    away_yellow_xg: number;
    total_yellow_xg: number;
    home_red_xg: number;
    away_red_xg: number;
    total_red_xg: number;
    booking_points: number;
  };
  total_cards_ladder: {
    line: number;
    over_prob: number;
    over_odds: number;
    under_prob: number;
    under_odds: number;
  }[];
  cards_recommendation: {
    pick: string;
    confidence: string;
    prob: number;
    odds: number;
    reason: string;
  };
  red_card_market: {
    yes_prob: number;
    yes_odds: number;
    no_prob: number;
    no_odds: number;
    recommendation: {
      pick: string;
      prob: number;
      odds: number;
      reason: string;
    };
  };
  team_most_cards: {
    home_prob: number;
    home_odds: number;
    tie_prob: number;
    tie_odds: number;
    away_prob: number;
    away_odds: number;
    recommendation: {
      pick: string;
      prob: number;
      odds: number;
      reason: string;
    };
  };
  top_booking_picks: FootballPlayerBookingEntry[];
  possible_bookings: FootballPlayerBookingEntry[];
}

export interface BasketballTournament {
  key: string;
  espn_slug: string;
  name: string;
  short_name: string;
  tier: string;
  region: string;
}

export interface BasketballTeamInfo {
  name: string;
  short_name: string;
  logo: string;
  score: number | null;
  record: string;
  linescores: number[];
  winner: boolean;
}

export interface BasketballMatchItem {
  event_id: string;
  name: string;
  short_name: string;
  start_time_utc: string;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED' | string;
  status_detail: string;
  period: number;
  clock: string;
  venue: string;
  league: {
    key: string;
    slug: string;
    name: string;
    short_name: string;
  };
  home_team: BasketballTeamInfo;
  away_team: BasketballTeamInfo;
  prediction: {
    engine: string;
    moneyline: {
      home_prob: number;
      away_prob: number;
      home_odds: number;
      away_odds: number;
    };
    three_way_reg: {
      home_prob: number;
      home_odds: number;
      draw_ot_prob: number;
      draw_ot_odds: number;
      away_prob: number;
      away_odds: number;
    };
    projected_score: {
      home: number;
      away: number;
      total: number;
      spread: number;
      total_line: number;
      over_prob: number;
      over_odds: number;
      under_prob: number;
      under_odds: number;
    };
    four_factors: {
      home: { efg_pct: number; tov_pct: number; orb_pct: number; ftr: number; pace: number };
      away: { efg_pct: number; tov_pct: number; orb_pct: number; ftr: number; pace: number };
    };
    top_recommendations: {
      market: string;
      pick: string;
      prob: number;
      odds: number;
      confidence: string;
      reason: string;
      slip_key: string;
    }[];
    micromarkets: {
      spread_ladder: {
        home_line: number;
        away_line: number;
        home_prob: number;
        home_odds: number;
        away_prob: number;
        away_odds: number;
      }[];
      totals_ladder: {
        line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
      }[];
      quarters: {
        label: string;
        home_proj: number;
        away_proj: number;
        total_line: number;
        over_prob: number;
        over_odds: number;
        under_prob: number;
        under_odds: number;
        home_win_prob: number;
        home_win_odds: number;
        away_win_prob: number;
        away_win_odds: number;
      }[];
      race_to: {
        target: number;
        home_prob: number;
        home_odds: number;
        away_prob: number;
        away_odds: number;
      }[];
      odd_even: {
        odd_prob: number;
        odd_odds: number;
        even_prob: number;
        even_odds: number;
      };
      player_props: {
        player: string;
        team: string;
        pos: string;
        live_pts: number | null;
        proj_pts: number;
        proj_reb: number;
        proj_ast: number;
        proj_pra: number;
        proj_3pm: number;
        pts_line: number;
        pts_over_prob: number;
        pts_over_odds: number;
        pts_under_prob: number;
        pts_under_odds: number;
        pra_line: number;
        pra_over_prob: number;
        pra_over_odds: number;
        reb_line: number;
        ast_line: number;
        tpm_line: number;
        verdict: string;
        reason: string;
      }[];
    };
  };
}

export interface BasketballMatchesResponse {
  sport: string;
  date: string | null;
  count: number;
  live_count: number;
  matches: BasketballMatchItem[];
}

export interface BasketballStandingRow {
  rank: number;
  team_name: string;
  short_name: string;
  logo: string;
  wins: string;
  losses: string;
  win_pct: string;
  streak: string;
  group: string;
}

export interface FootballPlayerScoringEntry {
  player: string;
  team: string;
  role: string;
  expected_xg: number;
  expected_shots: number;
  expected_sot: number;
  anytime_prob: number;
  anytime_odds: number;
  first_goal_prob: number;
  first_goal_odds: number;
  brace_prob: number;
  brace_odds: number;
  verdict: string;
  reason: string;
}

export interface CricketMatchesResponse {
  sport: string;
  provider: string;
  counts: {
    total: number;
    live: number;
    scheduled: number;
    finished: number;
    international: number;
    domestic: number;
    test: number;
    odi: number;
    t20: number;
    t10: number;
  };
  matches: CricketMatch[];
  tournaments: CricketTournament[];
}

export interface CricketPickItem {
  event_id: string;
  match_id: number;
  fixture: string;
  league: string;
  format: 'TEST' | 'ODI' | 'T20';
  format_label: string;
  scope: 'international' | 'domestic';
  status: 'LIVE' | 'SCHEDULED' | 'FINISHED';
  start_time_utc: string;
  home_team: CricketTeamSide;
  away_team: CricketTeamSide;
  market: string;
  pick: string;
  pick_side: 'HOME' | 'AWAY' | 'DRAW';
  probability: number;
  odds: number;
  fair_odds: number;
  confidence_tier: 'HIGH' | 'MEDIUM' | 'VALUE';
  tactical_edge: string;
  projected_total: string;
  model_basis: string;
  outcome_status: 'PENDING' | 'WON' | 'LOST';
  status_summary: string;
}

export interface CricketPredictionsResponse {
  sport: string;
  summary: {
    active_picks: number;
    live_edges: number;
    slips_count: number;
    settled_count: number;
    won_count: number;
    win_rate_pct: number;
  };
  live_picks: CricketPickItem[];
  high_probability_picks: CricketPickItem[];
  high_return_picks: CricketPickItem[];
  curated_slips: (DailyPredictionSlip & { id?: string; potential_return_10u?: number })[];
  settled_outcomes: CricketPickItem[];
}

export interface TournamentFuturesStanding {
  rank: number;
  team_id?: number;
  team_name: string;
  logo?: string;
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  gd?: number;
  points?: number;
  projected_points: number;
  title_prob: number;
  top4_prob: number;
  form_l5: string;
  strength_rating: number;
  best_outcome: string;
}

export interface TournamentFuturesResponse {
  sport: 'football' | 'cricket';
  league?: { code: string; name: string };
  available_leagues?: { code: string; name: string }[];
  tournament?: { id: string; name: string; format: string; scope: string };
  available_tournaments?: { id: string; name: string; short_name: string; format: string; scope: string }[];
  simulations: number;
  champion_favorite: TournamentFuturesStanding | null;
  top4_locks: TournamentFuturesStanding[];
  standings: TournamentFuturesStanding[];
}

export interface TacticalImprovementItem {
  area: string;
  issue: string;
  action: string;
}

export interface SideTacticalDiagnostics {
  team_name: string;
  side: 'home' | 'away';
  formation?: string | null;
  goals_for: number;
  goals_against: number;
  pillars: {
    attack: number;
    control: number;
    defense: number;
    discipline: number;
    set_pieces: number;
  };
  strongest_area: string;
  weakest_area: string;
  play_summary: string;
  what_they_lack: string[];
  improvements: TacticalImprovementItem[];
  efficiency_stats: {
    xg?: number | null;
    xga?: number | null;
    shots?: number | null;
    shots_on_target?: number | null;
    shots_against?: number | null;
    sot_against?: number | null;
    shot_accuracy_pct?: number | null;
    xg_per_shot?: number | null;
    conversion_pct?: number | null;
    possession_pct?: number | null;
    corners?: number | null;
    corners_against?: number | null;
    fouls?: number | null;
    yellow_cards?: number | null;
    red_cards?: number | null;
    saves?: number | null;
    goals_prevented?: number | null;
  };
  minute_windows: Record<string, { scored: number; conceded: number; cards: number }>;
  early_subs: string[];
  carded_players: string[];
  scored_first?: boolean | null;
  first_goal_minute?: number | null;
}

export interface ScenarioSplitStats {
  played: number;
  ppg: number;
  gf_pg: number;
  ga_pg: number;
  xg_pg?: number;
  xga_pg?: number;
  sot_pg?: number;
  corners_pg?: number;
}

export interface TeamWeaknessProfileResponse {
  team: { id: number; name: string };
  matches_analyzed: number;
  has_data: boolean;
  pillars: {
    attack: number;
    control: number;
    defense: number;
    discipline: number;
    set_pieces: number;
  };
  strongest_area: string;
  weakest_area: string;
  what_they_lack: string[];
  improvements: TacticalImprovementItem[];
  scenarios: {
    home?: ScenarioSplitStats;
    away?: ScenarioSplitStats;
    top_half_opponents?: ScenarioSplitStats;
    bottom_half_opponents?: ScenarioSplitStats;
    leading_hold_pct?: number | null;
    scored_first_samples?: number;
    comeback_ppg?: number | null;
    conceded_first_samples?: number;
    late_conceded_matches?: number;
  };
  betting_angles: string[];
}

export interface TacticalMismatchItem {
  edge_team: string;
  title: string;
  detail: string;
  angle: string;
}

export interface MatchTacticalDiagnosticsResponse {
  match_id: number;
  mode: 'post_match' | 'pre_match_mismatch';
  status: string;
  has_detailed_stats?: boolean;
  has_events?: boolean;
  home?: SideTacticalDiagnostics;
  away?: SideTacticalDiagnostics;
  home_profile?: TeamWeaknessProfileResponse | null;
  away_profile?: TeamWeaknessProfileResponse | null;
  mismatches?: TacticalMismatchItem[];
}

export interface TennisMatchItem {
  event_id: string;
  name: string;
  tournament: string;
  round: string;
  start_time_utc: string;
  status: 'LIVE' | 'UPCOMING' | 'FINISHED' | string;
  status_detail: string;
  league: { key: string; slug: string; name: string; short_name: string };
  home_team: { name: string; short_name: string; logo: string; sets: number[]; winner: boolean };
  away_team: { name: string; short_name: string; logo: string; sets: number[]; winner: boolean };
  prediction: {
    engine: string;
    surface: string;
    winner: { home_prob: number; away_prob: number; home_odds: number; away_odds: number };
    serve_metrics: {
      home_hold_pct: number;
      home_break_pct: number;
      away_hold_pct: number;
      away_break_pct: number;
      expected_games: number;
    };
    top_recommendations: {
      market: string;
      pick: string;
      prob: number;
      odds: number;
      confidence: string;
      reason: string;
      slip_key: string;
    }[];
    micromarkets: {
      set_scores: { score: string; prob: number; odds: number }[];
      games_ladder: { line: number; over_prob: number; over_odds: number; under_prob: number; under_odds: number }[];
      handicaps: { line: number; home_prob: number; home_odds: number; away_prob: number; away_odds: number }[];
      set1_winner: { home_prob: number; home_odds: number; away_prob: number; away_odds: number };
      tiebreak: { yes_prob: number; yes_odds: number; no_prob: number; no_odds: number };
      odd_even_games: { odd_prob: number; odd_odds: number; even_prob: number; even_odds: number };
    };
  };
}

export interface MultiSportLedgerResponse {
  sport: string;
  summary: {
    total_records: number;
    settled_count: number;
    won_count: number;
    lost_count: number;
    pending_count: number;
    win_rate_pct: number;
    net_units: number;
  };
  records: {
    id: number;
    sport: string;
    event_id: string;
    league: string;
    fixture: string;
    home_team: string;
    away_team: string;
    start_time_utc: string;
    status: string;
    home_score: string | null;
    away_score: string | null;
    winner_name: string | null;
    predicted_pick: string;
    predicted_prob: number;
    predicted_odds: number;
    outcome_status: string;
  }[];
}

