import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Crosshair,
  ShieldAlert,
  TrendingUp,
  Wrench,
  Activity,
} from 'lucide-react';
import {
  TacticalImprovementItem,
  TeamProfileResponse,
  TeamWeaknessProfileResponse,
} from '../../api/types';

export interface TeamWeaknessCardProps {
  profile?: TeamWeaknessProfileResponse;
  dossierProfile?: TeamProfileResponse;
  isLoading?: boolean;
}

const formatArea = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

function buildFallbackFromDossier(d: TeamProfileResponse): TeamWeaknessProfileResponse {
  const s = d.summary;
  const sp = d.splits;
  const pt = d.probabilities_and_trends;
  const st = d.situational_stats;

  const clamp = (v: number) => Math.max(18, Math.min(96, Math.round(v)));
  const attack = clamp(50 + (s.avg_scored - 1.2) * 18 - (pt.failed_to_score_pct - 25) * 0.4);
  const control = clamp(
    55 + ((st.avg_possession ?? 50) - 50) * 0.7 + ((st.avg_shots ?? 11) - 11) * 1.8
  );
  const defense = clamp(72 - s.avg_conceded * 15 + (pt.clean_sheet_pct - 25) * 0.35);
  const discipline = clamp(82 - (st.avg_yellow_cards ?? 1.8) * 9 - Math.max(0, (st.avg_fouls ?? 10) - 10) * 2);
  const setPieces = clamp(58 + ((st.avg_corners_for ?? 5) - (st.avg_corners_against ?? 5)) * 4.5);

  const pillars = {
    attack,
    control,
    defense,
    discipline,
    set_pieces: setPieces,
  };
  const weakest = (Object.keys(pillars) as (keyof typeof pillars)[]).reduce((a, b) =>
    pillars[a] <= pillars[b] ? a : b
  );
  const strongest = (Object.keys(pillars) as (keyof typeof pillars)[]).reduce((a, b) =>
    pillars[a] >= pillars[b] ? a : b
  );

  const lacks: string[] = [];
  const improvements: TacticalImprovementItem[] = [];
  const angles: string[] = [];

  if (pt.failed_to_score_pct >= 30 || s.avg_scored < 1.1) {
    lacks.push('Clinical Finisher / Box Threat');
    improvements.push({
      area: 'Attack & Finishing (Front Three / #9)',
      issue: `Failed to score in ${pt.failed_to_score_pct}% of games (${s.avg_scored} goals/game).`,
      action: 'Increase central box entries and high-value cutbacks rather than low-% long shots.',
    });
  }
  if (s.avg_conceded >= 1.4 || pt.clean_sheet_pct <= 22) {
    lacks.push('Defensive Compactness (CB / #6)');
    improvements.push({
      area: 'Backline & Holding Midfield',
      issue: `Concedes ${s.avg_conceded} goals/game with only ${pt.clean_sheet_pct}% clean sheets.`,
      action: 'Tighten spacing between the #6 pivot and centre-backs to cut central shots.',
    });
  }
  if (sp.away.played > 0 && sp.home.played > 0 && sp.away.avg_scored + 0.45 < sp.home.avg_scored) {
    lacks.push('Away Progression & Transition Pace');
    improvements.push({
      area: 'Away Game Plan (Wingbacks & Midfield)',
      issue: `Scoring drops from ${sp.home.avg_scored} at home to ${sp.away.avg_scored} away.`,
      action: 'Use quicker vertical outlets on the flanks when absorbing away pressure.',
    });
  }
  if ((pt.late_goal_75_pct ?? 0) >= 35) {
    lacks.push("Final-15' Stamina & Game Management");
    improvements.push({
      area: 'Late-Game Substitutions (75\'+)',
      issue: `Late goals (75'+) occur in ${pt.late_goal_75_pct}% of matches.`,
      action: 'Refresh wide defenders and central midfield legs before the 70th minute.',
    });
  }
  if ((st.avg_yellow_cards ?? 0) >= 2.2) {
    lacks.push('Transition Recovery Discipline');
    improvements.push({
      area: 'Fullbacks & Defensive Midfield Discipline',
      issue: `Averages ${st.avg_yellow_cards} yellow cards per match.`,
      action: 'Hold deeper rest-defense coverage during attacks to avoid tactical fouls.',
    });
  }

  if (lacks.length === 0) lacks.push('Consistent Finishing Margin');
  if (improvements.length === 0) {
    improvements.push({
      area: 'Sustaining Tempo',
      issue: `Solid ${s.ppg} PPG across ${s.played} matches (${s.avg_scored} GF / ${s.avg_conceded} GA).`,
      action: 'Maintain pressing intensity and convert early territorial control into goals.',
    });
  }

  if (pt.over_2_5_pct >= 55 && pt.btts_pct >= 55) {
    angles.push(`High-Event Profile: BTTS ${pt.btts_pct}% · Over 2.5 ${pt.over_2_5_pct}%`);
  }
  if ((pt.late_goal_75_pct ?? 0) >= 35) {
    angles.push(`Late-Goal Activity (75'+): ${pt.late_goal_75_pct}% of matches`);
  }
  if ((st.avg_corners_for ?? 0) >= 5.5) {
    angles.push(`Strong Corner Volume: ${st.avg_corners_for} corners/game`);
  }

  const homePpg = sp.home.played > 0 ? Number(((sp.home.wins * 3) / sp.home.played).toFixed(2)) : 0;
  const awayPpg = sp.away.played > 0 ? Number(((sp.away.wins * 3) / sp.away.played).toFixed(2)) : 0;

  return {
    team: { id: d.team.id, name: d.team.name },
    matches_analyzed: s.played,
    has_data: s.played > 0,
    pillars,
    strongest_area: strongest,
    weakest_area: weakest,
    what_they_lack: lacks.slice(0, 4),
    improvements: improvements.slice(0, 4),
    scenarios: {
      home: { played: sp.home.played, ppg: homePpg, gf_pg: sp.home.avg_scored, ga_pg: sp.home.avg_conceded },
      away: { played: sp.away.played, ppg: awayPpg, gf_pg: sp.away.avg_scored, ga_pg: sp.away.avg_conceded },
      late_conceded_matches: pt.late_goal_75_pct ? Math.round((pt.late_goal_75_pct / 100) * s.played) : 0,
    },
    betting_angles: angles,
  };
}

export const TeamWeaknessCard: React.FC<TeamWeaknessCardProps> = ({
  profile,
  dossierProfile,
  isLoading,
}) => {
  const effectiveProfile = useMemo(() => {
    if (profile && profile.has_data) return profile;
    if (dossierProfile && dossierProfile.summary?.played > 0) {
      return buildFallbackFromDossier(dossierProfile);
    }
    return null;
  }, [profile, dossierProfile]);

  if (isLoading && !effectiveProfile) {
    return (
      <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 animate-pulse space-y-3">
        <div className="h-5 bg-[#1D1D22] rounded w-1/3" />
        <div className="h-32 bg-[#1D1D22] rounded-xl" />
      </div>
    );
  }

  if (!effectiveProfile) {
    return (
      <section className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 text-xs text-[#9ca3af] flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-[#C2FF38]" />
        <span>Not enough finished match observations yet to compute tactical weaknesses for this club.</span>
      </section>
    );
  }

  const sc = effectiveProfile.scenarios;
  const st = dossierProfile?.situational_stats;
  const pt = dossierProfile?.probabilities_and_trends;
  const sum = dossierProfile?.summary;

  return (
    <section className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#C2FF38]" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Team Analyzer: Facts, Weaknesses &amp; Positions to Improve (Last {effectiveProfile.matches_analyzed} Games)
            </h3>
            <p className="text-[11px] font-mono text-[#9ca3af]">
              Club facts, issues, what they lack, positions to strengthen &amp; how to improve
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-[#ff4b4b]/15 text-[#ff4b4b] border border-[#ff4b4b]/30">
          <AlertTriangle className="w-3 h-3" />
          Weakest Area: {formatArea(effectiveProfile.weakest_area)}
        </span>
      </div>

      {/* Team Facts Strip */}
      {sum && pt && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs font-mono">
          <div className="p-2.5 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
            <div className="text-[10px] text-[#9ca3af] uppercase">PPG / Record</div>
            <div className="text-sm font-bold text-[#C2FF38] mt-0.5">{sum.ppg} PPG</div>
            <div className="text-[10px] text-[#9ca3af]">{sum.wins}W-{sum.draws}D-{sum.losses}L</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
            <div className="text-[10px] text-[#9ca3af] uppercase">Goals F / A</div>
            <div className="text-sm font-bold text-white mt-0.5">{sum.avg_scored} / {sum.avg_conceded}</div>
            <div className="text-[10px] text-[#9ca3af]">per match</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
            <div className="text-[10px] text-[#9ca3af] uppercase">Clean Sheet / FTS</div>
            <div className="text-sm font-bold text-white mt-0.5">{pt.clean_sheet_pct}% / {pt.failed_to_score_pct}%</div>
            <div className="text-[10px] text-[#9ca3af]">CS / Failed to score</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
            <div className="text-[10px] text-[#9ca3af] uppercase">Possession</div>
            <div className="text-sm font-bold text-white mt-0.5">
              {st?.avg_possession !== null && st?.avg_possession !== undefined ? `${st.avg_possession}%` : '—'}
            </div>
            <div className="text-[10px] text-[#9ca3af]">Average control</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
            <div className="text-[10px] text-[#9ca3af] uppercase">Shots / SoT</div>
            <div className="text-sm font-bold text-white mt-0.5">
              {st?.avg_shots ?? '—'} / {st?.avg_shots_on_target ?? '—'}
            </div>
            <div className="text-[10px] text-[#9ca3af]">Per match</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
            <div className="text-[10px] text-[#9ca3af] uppercase">Corners / Cards</div>
            <div className="text-sm font-bold text-white mt-0.5">
              {st?.avg_corners_for ?? '—'} / {st?.avg_yellow_cards ?? '—'}
            </div>
            <div className="text-[10px] text-[#9ca3af]">For / Yellows</div>
          </div>
        </div>
      )}

      {/* 5-Pillar Scores */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {Object.entries(effectiveProfile.pillars).map(([key, val]) => {
          const isWeak = key === effectiveProfile.weakest_area;
          return (
            <div
              key={key}
              className={`p-3 rounded-xl border ${
                isWeak
                  ? 'bg-[#ff4b4b]/10 border-[#ff4b4b]/35'
                  : 'bg-[#0B101C] border-[#2A2A32]'
              }`}
            >
              <div className="text-[10px] font-mono uppercase text-[#9ca3af]">{formatArea(key)}</div>
              <div className={`text-lg font-black font-mono mt-0.5 ${isWeak ? 'text-[#ff4b4b]' : 'text-white'}`}>
                {val}
                <span className="text-[10px] text-[#9ca3af] font-normal">/100</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#141417] mt-1.5 overflow-hidden">
                <div
                  className={`h-full rounded-full ${isWeak ? 'bg-[#ff4b4b]' : 'bg-[#C2FF38]'}`}
                  style={{ width: `${val}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Scenario Splits */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono text-xs">
        <div className="p-3 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af] uppercase">Home vs Away PPG</div>
          <div className="text-sm font-bold text-white mt-1">
            <span className="text-[#C2FF38]">{sc.home?.ppg ?? '—'}</span> vs{' '}
            <span className="text-zinc-200">{sc.away?.ppg ?? '—'}</span>
          </div>
          <div className="text-[10px] text-[#9ca3af] mt-0.5">
            GA/g: {sc.home?.ga_pg ?? '—'} (H) / {sc.away?.ga_pg ?? '—'} (A)
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af] uppercase">Top-Half vs Bottom</div>
          <div className="text-sm font-bold text-white mt-1">
            {sc.top_half_opponents?.played ? `${sc.top_half_opponents.ppg} PPG` : '—'} vs{' '}
            {sc.bottom_half_opponents?.played ? `${sc.bottom_half_opponents.ppg} PPG` : '—'}
          </div>
          <div className="text-[10px] text-[#9ca3af] mt-0.5">
            {sc.top_half_opponents?.played ?? 0} vs top / {sc.bottom_half_opponents?.played ?? 0} vs bottom
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af] uppercase">Lead Hold / Comeback</div>
          <div className="text-sm font-bold text-white mt-1">
            {sc.leading_hold_pct !== null && sc.leading_hold_pct !== undefined ? `${sc.leading_hold_pct}%` : '—'} hold
          </div>
          <div className="text-[10px] text-[#9ca3af] mt-0.5">
            Comeback PPG: {sc.comeback_ppg !== null && sc.comeback_ppg !== undefined ? sc.comeback_ppg : '—'}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af] uppercase">Late Goals (75'+)</div>
          <div className="text-sm font-bold text-[#ff4b4b] mt-1">
            {sc.late_conceded_matches ?? 0}/{effectiveProfile.matches_analyzed} games
          </div>
          <div className="text-[10px] text-[#9ca3af] mt-0.5">Conceded / active after 75'</div>
        </div>
      </div>

      {/* Issues, What They Lack, Positions to Improve & How to Improve */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-[#0B101C] border border-[#2A2A32] space-y-2.5">
          <div className="text-[10px] font-mono uppercase text-[#9ca3af] flex items-center gap-1">
            <Crosshair className="w-3 h-3 text-[#ff4b4b]" />
            <span>What They Lack &amp; Weaknesses</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {effectiveProfile.what_they_lack.map((lk) => (
              <span
                key={lk}
                className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#ff4b4b]/10 text-rose-300 border border-[#ff4b4b]/25"
              >
                {lk}
              </span>
            ))}
          </div>

          <div className="pt-1 space-y-2">
            <div className="text-[10px] font-mono uppercase text-[#9ca3af] flex items-center gap-1">
              <Wrench className="w-3 h-3 text-[#C2FF38]" />
              <span>Positions to Improve &amp; How to Improve</span>
            </div>
            {effectiveProfile.improvements.map((imp, idx) => (
              <div key={idx} className="p-2.5 rounded-lg bg-[#141417] border border-[#2A2A32] space-y-0.5">
                <div className="text-xs font-bold text-[#C2FF38]">{imp.area}</div>
                <div className="text-[11px] text-zinc-300">Issue: {imp.issue}</div>
                <div className="text-[11px] text-[#9ca3af]">How to improve: {imp.action}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#0B101C] border border-[#2A2A32] space-y-2.5">
          <div className="text-[10px] font-mono uppercase text-[#9ca3af] flex items-center gap-1">
            <TrendingUp className="w-3 h-3 text-[#C2FF38]" />
            <span>Scenario Betting Angles</span>
          </div>
          {effectiveProfile.betting_angles.length > 0 ? (
            <div className="space-y-1.5">
              {effectiveProfile.betting_angles.map((ang) => (
                <div
                  key={ang}
                  className="text-xs font-mono text-[#C2FF38] bg-[#141417] px-2.5 py-2 rounded-lg border border-[#2A2A32]"
                >
                  {ang}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[#9ca3af] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              <span>Balanced profile across recent fixtures.</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
