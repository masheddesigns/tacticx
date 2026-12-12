import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Eye, ArrowUpRight } from 'lucide-react';
import { formatDateTime } from '../../lib/utils';
import { Badge } from '../common/Badge';
import { LeagueLogo } from '../common/LeagueLogo';

export interface CompetitionData {
  code: string;
  name: string;
  season?: string;
  fixtureCount: number;
  finishedCount?: number;
  upcomingCount: number;
  oddsCount?: number;
  latestObservation?: string | null;
}

export interface CompetitionCardsProps {
  competitions: CompetitionData[];
}

export const CompetitionCards: React.FC<CompetitionCardsProps> = ({ competitions }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {competitions.map((comp) => {
        const latest = formatDateTime(comp.latestObservation);
        const hasFixtures = comp.fixtureCount > 0;
        const finishedCount = comp.finishedCount ?? Math.max(0, comp.fixtureCount - comp.upcomingCount);
        const finishedPct = comp.fixtureCount > 0 ? Math.min(100, Math.round((finishedCount / comp.fixtureCount) * 100)) : 0;

        return (
          <div
            key={comp.code}
            className="group rounded-2xl border border-[#2A2A32] bg-[#141417] p-5 flex flex-col justify-between hover:border-[#C2FF38]/40 transition-all shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <LeagueLogo league={comp.code} size="lg" className="shadow-md shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-white font-sans truncate">{comp.name}</h3>
                    <span className="text-[11px] font-mono text-[#9ca3af]">{comp.code}</span>
                  </div>
                </div>
                <Badge variant={hasFixtures ? 'success' : 'outline'}>
                  {comp.season || 'Historical'}
                </Badge>
              </div>

              {/* Bold KPI Tiles */}
              <div className="grid grid-cols-2 gap-2.5 mt-4">
                <div className="p-3 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9ca3af] block">
                    Recorded
                  </span>
                  <div className="text-xl font-black font-mono text-white mt-0.5">
                    {comp.fixtureCount}
                  </div>
                  {comp.finishedCount !== undefined && comp.fixtureCount > 0 && (
                    <span className="text-[10px] font-mono text-[#9ca3af]">
                      {comp.finishedCount} FT
                    </span>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#0B101C] border border-[#2A2A32]">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9ca3af] block">
                    Upcoming
                  </span>
                  <div
                    className={`text-xl font-black font-mono mt-0.5 ${
                      comp.upcomingCount > 0 ? 'text-[#C2FF38]' : 'text-zinc-500'
                    }`}
                  >
                    {comp.upcomingCount}
                  </div>
                  <span className="text-[10px] font-mono text-[#9ca3af]">
                    {comp.oddsCount !== undefined && comp.oddsCount > 0 ? `${comp.oddsCount} w/ Odds` : 'Scheduled'}
                  </span>
                </div>
              </div>

              {/* Season Completion Progress Bar */}
              <div className="mt-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono text-[#9ca3af]">
                  <span>Season Coverage</span>
                  <span className="text-zinc-200 font-semibold">{finishedPct}% FT</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#0B101C] border border-[#2A2A32] overflow-hidden">
                  <div
                    className="h-full bg-[#C2FF38] rounded-full transition-all"
                    style={{ width: `${finishedPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#2A2A32]/70 text-[11px] font-mono">
                <span className="text-[#9ca3af] flex items-center gap-1.5 font-sans">
                  <Eye className="w-3.5 h-3.5 text-zinc-500" /> Latest
                </span>
                <span className="text-zinc-300" title={latest.full}>
                  {latest.date !== '—' ? latest.date : 'None'}
                </span>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#2A2A32] flex items-center justify-between">
              <span className="text-[11px] text-[#9ca3af] font-sans flex items-center gap-1.5">
                <Calendar className="w-3 h-3 text-zinc-500" />
                {hasFixtures ? 'Intelligence ready' : 'Awaiting provider'}
              </span>
              <Link
                to={`/matches?league=${encodeURIComponent(comp.code)}`}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-sans font-bold bg-[#0B101C] text-[#C2FF38] group-hover:bg-[#C2FF38] group-hover:text-[#0B101C] border border-[#2A2A32] group-hover:border-[#C2FF38] transition-all"
              >
                <span>Browse</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
};
