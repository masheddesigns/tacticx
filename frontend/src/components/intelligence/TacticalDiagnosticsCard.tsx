import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import {
  MatchTacticalDiagnosticsResponse,
  SideTacticalDiagnostics,
} from '../../api/types';
import { TeamLogo } from '../common/TeamLogo';
import { TeamLink } from '../common/TeamLink';

export interface TacticalDiagnosticsCardProps {
  diagnostics?: MatchTacticalDiagnosticsResponse;
  isLoading?: boolean;
  homeTeamName: string;
  awayTeamName: string;
}

const PILLAR_LABELS: { key: keyof SideTacticalDiagnostics['pillars']; label: string }[] = [
  { key: 'attack', label: 'Attack' },
  { key: 'control', label: 'Control' },
  { key: 'defense', label: 'Defense' },
  { key: 'discipline', label: 'Discipline' },
  { key: 'set_pieces', label: 'Set Pieces' },
];

const formatArea = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const SideReportPanel: React.FC<{ side: SideTacticalDiagnostics }> = ({ side }) => {
  const eff = side.efficiency_stats;
  const windowEntries = Object.entries(side.minute_windows || {});

  return (
    <div className="rounded-xl bg-[#0B101C]/80 border border-[#2A2A32] p-4 space-y-4">
      {/* Club Header & Weakest Area Callout */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2.5 min-w-0">
          <TeamLogo teamName={side.team_name} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-white truncate">
                <TeamLink teamName={side.team_name} />
              </h3>
              {side.formation && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#141417] border border-[#2A2A32] text-[#9ca3af]">
                  {side.formation}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#9ca3af] mt-0.5">{side.play_summary}</p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-[#ff4b4b]/15 text-[#ff4b4b] border border-[#ff4b4b]/30 shrink-0">
          <AlertTriangle className="w-3 h-3" />
          Weakest: {formatArea(side.weakest_area)} ({side.pillars[side.weakest_area as keyof typeof side.pillars] ?? 50})
        </span>
      </div>

      {/* 5-Pillar KPI Bars */}
      <div className="space-y-2">
        {PILLAR_LABELS.map(({ key, label }) => {
          const val = side.pillars[key] ?? 50;
          const isWeak = side.weakest_area === key;
          const barColor = isWeak
            ? 'bg-[#ff4b4b]'
            : val >= 70
            ? 'bg-[#C2FF38]'
            : 'bg-[#3b82f6]';
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className={isWeak ? 'text-[#ff4b4b] font-bold' : 'text-zinc-300'}>{label}</span>
                <span className="text-white font-bold">{val}/100</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#141417] border border-[#2A2A32] overflow-hidden">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${val}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Game Stats Efficiency Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono">
        <div className="p-2 rounded-lg bg-[#141417] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af]">Shot Acc</div>
          <div className="text-xs font-bold text-white mt-0.5">
            {eff.shot_accuracy_pct !== null && eff.shot_accuracy_pct !== undefined ? `${eff.shot_accuracy_pct}%` : '—'}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[#141417] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af]">xG / Shot</div>
          <div className="text-xs font-bold text-[#C2FF38] mt-0.5">
            {eff.xg_per_shot !== null && eff.xg_per_shot !== undefined ? eff.xg_per_shot.toFixed(2) : '—'}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[#141417] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af]">Saves</div>
          <div className="text-xs font-bold text-white mt-0.5">
            {eff.saves !== null && eff.saves !== undefined ? eff.saves : '—'}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[#141417] border border-[#2A2A32]">
          <div className="text-[10px] text-[#9ca3af]">Cards (Y/R)</div>
          <div className="text-xs font-bold text-amber-300 mt-0.5">
            {eff.yellow_cards ?? 0}/{eff.red_cards ?? 0}
          </div>
        </div>
      </div>

      {/* Minute-Window Danger Zones */}
      {windowEntries.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#9ca3af] flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#C2FF38]" />
            <span>Minute-Window Impact</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[10px]">
            {windowEntries.map(([win, stats]) => (
              <div
                key={win}
                className={`p-2 rounded-lg border ${
                  stats.conceded > 0
                    ? 'bg-[#ff4b4b]/10 border-[#ff4b4b]/30'
                    : stats.scored > 0
                    ? 'bg-[#C2FF38]/10 border-[#C2FF38]/30'
                    : 'bg-[#141417] border-[#2A2A32]'
                }`}
              >
                <div className="text-[#9ca3af] font-bold">{win}</div>
                <div className="mt-1 text-white">
                  <span className="text-[#C2FF38]">+{stats.scored}</span> /{' '}
                  <span className="text-[#ff4b4b]">-{stats.conceded}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* What They Lack */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[#9ca3af]">
          What They Lack
        </div>
        <div className="flex flex-wrap gap-1.5">
          {side.what_they_lack.map((item) => (
            <span
              key={item}
              className="px-2 py-0.5 rounded-md text-[11px] font-sans font-semibold bg-[#ff4b4b]/10 text-rose-300 border border-[#ff4b4b]/25"
            >
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* Where & What to Improve */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[#9ca3af] flex items-center gap-1">
          <Wrench className="w-3 h-3 text-[#C2FF38]" />
          <span>Where &amp; What to Improve</span>
        </div>
        <div className="space-y-2">
          {side.improvements.map((imp, idx) => (
            <div key={idx} className="p-2.5 rounded-lg bg-[#141417] border border-[#2A2A32] space-y-1">
              <div className="text-xs font-bold text-[#C2FF38]">{imp.area}</div>
              <div className="text-[11px] text-zinc-300">{imp.issue}</div>
              <div className="text-[11px] text-[#9ca3af] italic">Fix: {imp.action}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TacticalDiagnosticsCard: React.FC<TacticalDiagnosticsCardProps> = ({
  diagnostics,
  isLoading,
  homeTeamName,
  awayTeamName,
}) => {
  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-6 animate-pulse space-y-3">
        <div className="h-5 bg-[#1D1D22] rounded w-1/3" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-56 bg-[#1D1D22] rounded-xl" />
          <div className="h-56 bg-[#1D1D22] rounded-xl" />
        </div>
      </div>
    );
  }

  if (!diagnostics) return null;

  if (diagnostics.mode === 'post_match' && diagnostics.home && diagnostics.away) {
    return (
      <section className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#C2FF38]/10 border border-[#C2FF38]/30 text-[#C2FF38]">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Post-Match Tactical &amp; Weakness Report
              </h2>
              <p className="text-[11px] font-mono text-[#9ca3af]">
                How both teams played, weak zones, efficiency stats &amp; areas to improve
              </p>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-[#0B101C] border border-[#2A2A32] text-[#C2FF38]">
            {diagnostics.has_detailed_stats ? 'Full Stats Verified' : 'Score & Events Mode'}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SideReportPanel side={diagnostics.home} />
          <SideReportPanel side={diagnostics.away} />
        </div>
      </section>
    );
  }

  // Pre-Match Mismatch Mode
  const mismatches = diagnostics.mismatches || [];
  const hp = diagnostics.home_profile;
  const ap = diagnostics.away_profile;

  return (
    <section className="rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 space-y-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2A2A32]">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#C2FF38]/10 border border-[#C2FF38]/30 text-[#C2FF38]">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">
              Pre-Match Tactical Mismatch &amp; Weakness Radar
            </h2>
            <p className="text-[11px] font-mono text-[#9ca3af]">
              Rolling club weaknesses, what each side lacks &amp; exploitable matchup edges
            </p>
          </div>
        </div>
      </div>

      {mismatches.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {mismatches.map((mm, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-[#C2FF38]/[0.06] border border-[#C2FF38]/35 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C2FF38]" />
                  {mm.title}
                </span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#C2FF38] text-[#0B101C]">
                  {mm.angle}
                </span>
              </div>
              <p className="text-[11px] text-zinc-300">{mm.detail}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { label: homeTeamName, prof: hp },
          { label: awayTeamName, prof: ap },
        ].map(({ label, prof }) => (
          <div key={label} className="p-4 rounded-xl bg-[#0B101C]/80 border border-[#2A2A32] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TeamLogo teamName={label} size="xs" />
                <TeamLink teamId={prof?.team?.id} teamName={label} className="text-xs font-bold text-white" />
              </div>
              {prof?.has_data && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ff4b4b]/15 text-[#ff4b4b] border border-[#ff4b4b]/30">
                  Weakness: {formatArea(prof.weakest_area)}
                </span>
              )}
            </div>

            {prof?.has_data ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {prof.what_they_lack.map((lk) => (
                    <span
                      key={lk}
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#141417] text-rose-300 border border-[#2A2A32]"
                    >
                      Lacks: {lk}
                    </span>
                  ))}
                </div>
                {prof.betting_angles.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-[#2A2A32]/70">
                    {prof.betting_angles.map((ang) => (
                      <div key={ang} className="text-[11px] font-mono text-[#C2FF38] flex items-center gap-1.5">
                        <TrendingUp className="w-3 h-3 shrink-0" />
                        <span>{ang}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-[#9ca3af] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                <span>Awaiting more finished match observations for rolling weakness profile.</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
