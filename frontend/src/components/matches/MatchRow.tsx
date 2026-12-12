import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Clock, Shield, CheckCircle2 } from 'lucide-react';
import { MatchListItem } from '../../api/types';
import { formatDateTime, getSavedTimeZone } from '../../lib/utils';
import { Badge } from '../common/Badge';
import { TeamLogo } from '../common/TeamLogo';
import { TeamLink } from '../common/TeamLink';

export interface MatchRowProps {
  match: MatchListItem;
  timeZone?: 'UTC' | 'local' | string;
}

const getTeamInitials = (name?: string | null): string => {
  if (!name) return '??';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 3).toUpperCase();
};

const getTeamColorStyle = (name?: string | null): string => {
  if (!name) return 'bg-[#1D1D22] text-slate-300 border-[#2A2A32]';
  const colors = [
    'bg-red-950/80 text-red-300 border-red-800/60',
    'bg-blue-950/80 text-blue-300 border-blue-800/60',
    'bg-[#C2FF38]/10 text-[#C2FF38] border-[#C2FF38]/30',
    'bg-amber-950/80 text-amber-300 border-amber-800/60',
    'bg-purple-950/80 text-[#3b82f6] border-purple-800/60',
    'bg-cyan-950/80 text-cyan-300 border-cyan-800/60',
    'bg-indigo-950/80 text-[#3b82f6] border-indigo-800/60',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) & 0xffffffff;
  return colors[Math.abs(hash) % colors.length];
};

export const MatchRow: React.FC<MatchRowProps> = ({ match, timeZone = getSavedTimeZone() }) => {
  const kickoff = formatDateTime(match.kickoff_at, timeZone);

  const getStatusBadgeVariant = (status: string) => {
    switch (status.toUpperCase()) {
      case 'LIVE':
      case 'HALFTIME':
        return 'error';
      case 'FINISHED':
        return 'default';
      case 'POSTPONED':
      case 'SUSPENDED':
      case 'CANCELLED':
        return 'warning';
      case 'SCHEDULED':
      case 'PRE_MATCH':
        return 'info';
      default:
        return 'outline';
    }
  };

  const isLive = match.status.toUpperCase() === 'LIVE' || match.status.toUpperCase() === 'HALFTIME';
  const isFinished = match.status.toUpperCase() === 'FINISHED';
  const hasScore = match.home_score !== null && match.away_score !== null && match.home_score !== undefined;

  const homeScore = match.home_score ?? 0;
  const awayScore = match.away_score ?? 0;
  const isHomeWinner = hasScore && homeScore > awayScore;
  const isAwayWinner = hasScore && awayScore > homeScore;

  const homeInitials = getTeamInitials(match.home_team_name);
  const awayInitials = getTeamInitials(match.away_team_name);

  return (
    <div
      className={`group flex flex-col sm:flex-row items-stretch sm:items-center justify-between px-3.5 sm:px-4 py-2.5 bg-surface-card hover:bg-surface-cardMuted/60 border-b border-surface-border transition-colors gap-2.5 sm:gap-4 ${
        isLive ? 'border-l-2 border-l-rose-500 bg-rose-500/[0.03]' : ''
      }`}
    >
      {/* Left: Compact Kickoff Time / Live Status */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex sm:flex-col items-center justify-between sm:justify-center w-full sm:w-14 text-center gap-2 sm:gap-0.5">
          {isLive ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold font-mono text-rose-600 dark:text-rose-400">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping inline-block" />
              {match.minute ? `${match.minute}'` : 'LIVE'}
              <span className="sr-only">LIVE</span>
            </span>
          ) : (
            <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
              {kickoff.time}
            </span>
          )}

          <span className="text-[10px] font-sans font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {isLive ? kickoff.time : isFinished ? 'FINISHED' : match.status === 'SCHEDULED' ? 'PRE' : match.status}
          </span>
        </div>

        <div className="h-7 w-px bg-surface-border hidden sm:block" />
      </div>

      {/* Center: Clean Teams + Inline Score / VS */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <TeamLogo teamName={match.home_team_name} logoUrl={match.home_team_logo} size="sm" />
              <TeamLink
                teamId={match.home_team_id}
                teamName={match.home_team_name || 'Home Team'}
                className={`truncate text-xs sm:text-[13px] font-sans ${
                  isHomeWinner
                    ? 'font-bold text-slate-900 dark:text-white'
                    : isFinished
                    ? 'text-slate-600 dark:text-slate-300 font-medium'
                    : 'text-slate-900 dark:text-slate-100 font-medium'
                }`}
              />
            </div>

            <div className="flex items-center gap-2">
              <TeamLogo teamName={match.away_team_name} logoUrl={match.away_team_logo} size="sm" />
              <TeamLink
                teamId={match.away_team_id}
                teamName={match.away_team_name || 'Away Team'}
                className={`truncate text-xs sm:text-[13px] font-sans ${
                  isAwayWinner
                    ? 'font-bold text-slate-900 dark:text-white'
                    : isFinished
                    ? 'text-slate-600 dark:text-slate-300 font-medium'
                    : 'text-slate-900 dark:text-slate-100 font-medium'
                }`}
              />
            </div>
          </div>

          {/* Inline Score or VS (No Nested Box) */}
          <div className="shrink-0 flex items-center justify-end min-w-[52px]">
            {hasScore ? (
              <span
                className={`font-mono tabular-nums text-sm sm:text-base font-bold tracking-tight ${
                  isLive
                    ? 'text-rose-600 dark:text-[#C2FF38]'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {match.home_score} - {match.away_score}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono font-semibold uppercase">
                vs
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Quiet Intel Indicator & Match Link */}
      <div className="flex items-center gap-3 justify-between sm:justify-end shrink-0 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-surface-border">
        {match.prediction_eligible !== false ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-amber-700 dark:text-[#C2FF38]">
            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Intelligence Ready</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-sans text-slate-500 dark:text-slate-400">
            <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Audited</span>
          </span>
        )}

        <Link
          to={`/matches/${match.id}`}
          aria-label={`Analyze ${match.home_team_name || 'Home'} vs ${match.away_team_name || 'Away'}`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-sans font-semibold text-slate-700 dark:text-slate-200 hover:bg-[#C2FF38] hover:text-[#0B101C] group-hover:text-slate-900 dark:group-hover:text-white transition-colors"
        >
          <span>Analyze</span>
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
};
