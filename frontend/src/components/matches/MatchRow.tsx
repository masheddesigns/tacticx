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
    'bg-[#FEE100]/10 text-[#FEE100] border-[#FEE100]/30',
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
      className={`group flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-3.5 sm:px-4 sm:py-3.5 bg-[#141417] hover:bg-[#1D1D22]/80 border-b border-[#2A2A32] transition-colors gap-3 ${
        isLive ? 'border-l-2 border-l-[#ff4b4b] bg-[#ff4b4b]/[0.03]' : ''
      }`}
    >
      {/* Left: FotMob Status & Kickoff Time Column */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex flex-col items-center justify-center w-16 text-center">
          {isLive ? (
            <div className="flex flex-col items-center">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold font-mono text-[#ff4b4b] bg-[#ff4b4b]/10 border border-[#ff4b4b]/30 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff4b4b] animate-ping inline-block" />
                {match.minute ? `${match.minute}'` : 'LIVE'}
              </span>
              <span className="sr-only">LIVE</span>
            </div>
          ) : (
            <Badge variant={getStatusBadgeVariant(match.status)} size="sm">
              {match.status}
            </Badge>
          )}

          <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center gap-0.5">
            <Clock className="w-2.5 h-2.5 text-slate-500" />
            <span>{kickoff.time}</span>
          </div>
        </div>

        <div className="h-8 w-px bg-[#2A2A32] hidden sm:block" />
      </div>

      {/* Center: FotMob Teams and Score */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between sm:justify-start gap-4">
          {/* Teams Stack / Side-by-side Layout */}
          <div className="flex-1 min-w-0 space-y-1.5">
            {/* Home Team */}
            <div className="flex items-center gap-2.5">
              <TeamLogo teamName={match.home_team_name} logoUrl={match.home_team_logo} size="md" />
              <TeamLink
                teamId={match.home_team_id}
                teamName={match.home_team_name || 'Home Team'}
                className={`truncate text-xs sm:text-sm font-sans ${
                  isHomeWinner ? 'font-bold text-white' : isFinished ? 'text-slate-300 font-medium' : 'text-slate-100 font-medium'
                }`}
              />
            </div>

            {/* Away Team */}
            <div className="flex items-center gap-2.5">
              <TeamLogo teamName={match.away_team_name} logoUrl={match.away_team_logo} size="md" />
              <TeamLink
                teamId={match.away_team_id}
                teamName={match.away_team_name || 'Away Team'}
                className={`truncate text-xs sm:text-sm font-sans ${
                  isAwayWinner ? 'font-bold text-white' : isFinished ? 'text-slate-300 font-medium' : 'text-slate-100 font-medium'
                }`}
              />
            </div>
          </div>

          {/* Parimatch Score Box */}
          <div className="shrink-0 flex flex-col items-center justify-center px-2 sm:px-3">
            {hasScore ? (
              <span
                className={`min-w-[64px] text-center px-2.5 py-1.5 rounded-xl bg-[#0B0B0D] border font-mono text-sm sm:text-base font-bold tracking-wider shadow-inner ${
                  isLive
                    ? 'border-[#ff4b4b]/40 text-[#FEE100]'
                    : 'border-[#2A2A32] text-white'
                }`}
              >
                {match.home_score} - {match.away_score}
              </span>
            ) : (
              <span className="min-w-[52px] text-center text-xs text-[#9ca3af] font-mono font-semibold px-2.5 py-1.5 rounded-xl bg-[#0B0B0D] border border-[#2A2A32]">
                VS
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Right: Intel Pill & Analyze Link */}
      <div className="flex items-center gap-3 justify-between sm:justify-end shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#2A2A32]">
        <div className="flex items-center gap-2">
          {match.prediction_eligible !== false ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-sans font-medium text-[#FEE100] bg-[#FEE100]/10 border border-[#FEE100]/25 px-2.5 py-1 rounded-lg">
              <CheckCircle2 className="w-3 h-3" />
              Intelligence Ready
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-sans text-[#9ca3af] bg-[#1D1D22] px-2.5 py-1 rounded-lg border border-[#2A2A32]">
              <Shield className="w-3 h-3" />
              Audit Complete
            </span>
          )}
        </div>

        <Link
          to={`/matches/${match.id}`}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-sans font-bold text-zinc-100 bg-[#0B0B0D] group-hover:bg-[#FEE100] group-hover:text-[#0B0B0D] border border-[#2A2A32] group-hover:border-[#FEE100] transition-all shadow-sm"
        >
          <span>Analyze</span>
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
        </Link>
      </div>
    </div>
  );
};
