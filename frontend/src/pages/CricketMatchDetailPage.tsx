import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  Clock,
  Globe,
  History,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Swords,
} from 'lucide-react';
import { apiClient } from '../api/client';
import { CricketHistoryItem } from '../api/types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { CricketMicroMarketsSection } from '../components/sports/CricketMicroMarketsSection';
import { useSlipBuilder } from '../context/SlipBuilderContext';

function formatLocalTime(iso: string): string {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const TeamBadge: React.FC<{ logo: string; name: string; shortName: string }> = ({
  logo,
  name,
  shortName,
}) => {
  const [failed, setFailed] = useState(false);
  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={name}
        onError={() => setFailed(true)}
        className="w-10 h-10 rounded-full object-contain bg-slate-900 border border-[#242938] shrink-0"
      />
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-slate-800 border border-[#242938] flex items-center justify-center text-xs font-bold text-slate-200 shrink-0">
      {shortName.slice(0, 3)}
    </div>
  );
};

export const CricketMatchDetailPage: React.FC = () => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const [historyTab, setHistoryTab] = useState<'h2h' | 'recent' | 'table'>('h2h');
  const { toggleLeg, hasLeg } = useSlipBuilder();

  const query = useQuery({
    queryKey: ['cricket-match-detail', eventId],
    queryFn: ({ signal }) => apiClient.getCricketMatchDetail(eventId, signal),
    enabled: Boolean(eventId),
    refetchInterval: 30_000,
  });

  if (query.isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex justify-center">
        <LoadingSpinner label="Loading Cricket Match Intelligence & H2H..." />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-4">
        <Link
          to="/cricket"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#21e786] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Cricket Matches
        </Link>
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-300">
          Cricket match not found or feed temporarily unavailable.
        </div>
      </div>
    );
  }

  const m = query.data;
  const hp = m.intelligence.home_win_prob;
  const ap = m.intelligence.away_win_prob;
  const dp = m.intelligence.draw_prob;
  const isHomeFav = hp >= ap;
  const favName = isHomeFav ? m.home_team.name : m.away_team.name;
  const favProb = Math.max(5, Math.min(96, isHomeFav ? hp : ap));
  const favOdds = Number(Math.max(1.04, (100 / favProb) * 0.96).toFixed(2));
  const legId = `cricket-${m.event_id}`;

  const renderHistoryList = (items: CricketHistoryItem[] = [], emptyMsg: string) => {
    if (!items.length) {
      return <p className="text-xs text-slate-400 py-3">{emptyMsg}</p>;
    }
    return (
      <div className="space-y-2">
        {items.map((it) => (
          <div
            key={it.event_id}
            className="rounded-lg border border-[#242938] bg-[#0e121b] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div>
              <div className="font-semibold text-slate-100">
                {it.home_team} vs {it.away_team}
              </div>
              <div className="text-[10px] text-slate-400">
                {it.format} · {it.league} · {formatLocalTime(it.start_time_utc)}
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                it.winner
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {it.winner ? `Winner: ${it.winner}` : it.status}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/cricket"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#111520] text-slate-300 border border-[#242938] hover:text-white hover:border-[#21e786]/40 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#21e786]" />
          <span>Back to Cricket Fixtures</span>
        </Link>

        <div className="flex items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
            {m.format_label}
          </span>
          <span className="px-2 py-0.5 rounded font-medium uppercase bg-amber-500/10 text-amber-300 border border-amber-500/25">
            {m.scope}
          </span>
          <span className="text-slate-400 flex items-center gap-1">
            <Globe className="w-3.5 h-3.5 text-[#21e786]" />
            {m.league.name}
          </span>
        </div>
      </div>

      {/* Hero Scoreboard Card */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#21e786]" />
            {formatLocalTime(m.start_time_utc)}
          </span>
          {m.status === 'LIVE' ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              LIVE · {m.status_detail}
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-300 border border-slate-700">
              {m.status}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-2">
          {[m.home_team, m.away_team].map((team, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#242938] bg-[#0e121b] p-4 space-y-2.5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge logo={team.logo} name={team.name} shortName={team.short_name} />
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-base font-bold truncate ${
                      team.winner ? 'text-[#21e786]' : 'text-white'
                    }`}
                  >
                    {team.name}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {idx === 0 ? 'Home / Team 1' : 'Away / Team 2'}
                    {team.form_l5 && team.form_l5 !== '—' ? ` · Form: ${team.form_l5}` : ''}
                  </div>
                </div>
              </div>
              <div className="text-sm font-mono font-bold text-white bg-[#141925] border border-[#242938] rounded-lg px-3 py-2">
                {team.score || 'Yet to bat'}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1e2433]">
          <div className="text-xs text-slate-300">{m.status_summary}</div>
          {m.venue.name && (
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {m.venue.name}
                {m.venue.city ? `, ${m.venue.city}` : ''}
                {m.venue_profile?.pitch_label ? ` · ${m.venue_profile.pitch_label}` : ''}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Quantitative Engine & Slip Action */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#21e786]">
              <Sparkles className="w-4 h-4" />
              <span>{m.intelligence.model_basis}</span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{m.intelligence.tactical_edge}</p>
          </div>

          {m.status !== 'FINISHED' && (
            <button
              type="button"
              onClick={() =>
                toggleLeg({
                  id: legId,
                  sport: 'cricket',
                  match_id: Number(m.event_id) || 0,
                  fixture: m.name,
                  league: `${m.format_label} · ${m.league.name}`,
                  market: 'Match Winner',
                  pick: `${favName} Win`,
                  odds: favOdds,
                  probability: favProb / 100,
                  ev_edge: m.intelligence.tactical_edge,
                  kickoff_utc: m.start_time_utc,
                })
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors ${
                hasLeg(legId)
                  ? 'bg-[#21e786]/20 text-[#21e786] border-[#21e786]/40'
                  : 'bg-[#21e786] text-[#090d16] border-[#21e786] hover:bg-[#1ad478]'
              }`}
            >
              {hasLeg(legId) ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>In Custom Slip</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Add {favName} Win (@{favOdds.toFixed(2)}) to Slip</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Win Probability Bar */}
        <div className="space-y-2 rounded-xl bg-[#0e121b] border border-[#242938] p-4">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-emerald-400">
              {m.home_team.name}: {hp}%
            </span>
            {dp > 0 && <span className="text-amber-300">Draw: {dp}%</span>}
            <span className="text-sky-400">
              {m.away_team.name}: {ap}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
            <div className="bg-emerald-500 h-full" style={{ width: `${hp}%` }} />
            {dp > 0 && <div className="bg-amber-400 h-full" style={{ width: `${dp}%` }} />}
            <div className="bg-sky-500 h-full" style={{ width: `${ap}%` }} />
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#161b28] border border-[#242938] p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Projected / Target</div>
            <div className="text-sm font-bold text-white mt-0.5">{m.intelligence.projected_total}</div>
          </div>
          <div className="rounded-xl bg-[#161b28] border border-[#242938] p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Model Agreement</div>
            <div className="text-sm font-bold text-[#21e786] mt-0.5">
              {m.intelligence.model_agreement ?? 95.0}%
            </div>
          </div>
          <div className="rounded-xl bg-[#161b28] border border-[#242938] p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">DLS Resource Left</div>
            <div className="text-sm font-bold text-sky-300 mt-0.5">
              {m.intelligence.resource_pct != null ? `${m.intelligence.resource_pct}%` : 'Pre-Chase / N/A'}
            </div>
          </div>
          <div className="rounded-xl bg-[#161b28] border border-[#242938] p-3">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">H2H Signal</div>
            <div className="text-sm font-bold text-amber-300 mt-0.5">
              {m.intelligence.h2h_summary || 'Prior / Form'}
            </div>
          </div>
        </div>

        {m.intelligence.market_odds && (
          <div className="rounded-xl bg-[#161b28] border border-[#242938] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <span className="font-semibold text-white">Bookmaker Market Consensus</span>
              <span className="text-slate-400 ml-2">
                ({m.intelligence.market_odds.bookmakers_count} books · Shin margin-stripped)
              </span>
            </div>
            <div className="flex items-center gap-4 font-mono">
              <span className="text-emerald-400">
                {m.home_team.short_name} @{m.intelligence.market_odds.home_odds.toFixed(2)} ({m.intelligence.market_odds.shin_home_prob}%)
              </span>
              <span className="text-sky-400">
                {m.away_team.short_name} @{m.intelligence.market_odds.away_odds.toFixed(2)} ({m.intelligence.market_odds.shin_away_prob}%)
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Parimatch-Style Micro-Markets & Visualizations */}
      <CricketMicroMarketsSection match={m} />

      {/* Home & Away Split Stats */}
      {(m.home_splits || m.away_splits) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#242938] bg-[#111520] p-4 space-y-2">
            <div className="text-xs font-bold text-emerald-400">
              {m.home_team.name} · Home Record
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Played</div>
                <div className="font-bold text-white">{m.home_splits?.played ?? 0}</div>
              </div>
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Won</div>
                <div className="font-bold text-emerald-400">{m.home_splits?.won ?? 0}</div>
              </div>
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Lost</div>
                <div className="font-bold text-rose-400">{m.home_splits?.lost ?? 0}</div>
              </div>
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Win %</div>
                <div className="font-bold text-amber-300">{m.home_splits?.win_pct ?? 0}%</div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#242938] bg-[#111520] p-4 space-y-2">
            <div className="text-xs font-bold text-sky-400">
              {m.away_team.name} · Away Record
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Played</div>
                <div className="font-bold text-white">{m.away_splits?.played ?? 0}</div>
              </div>
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Won</div>
                <div className="font-bold text-emerald-400">{m.away_splits?.won ?? 0}</div>
              </div>
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Lost</div>
                <div className="font-bold text-rose-400">{m.away_splits?.lost ?? 0}</div>
              </div>
              <div className="rounded-lg bg-[#0e121b] p-2">
                <div className="text-[10px] text-slate-400">Win %</div>
                <div className="font-bold text-amber-300">{m.away_splits?.win_pct ?? 0}%</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Previous Games, League Table & H2H Section */}
      <section className="rounded-2xl border border-[#242938] bg-[#111520] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#21e786]" />
            <h2 className="text-sm font-bold text-white">League Table, Recent Matches &amp; H2H</h2>
          </div>

          <div className="flex items-center rounded-lg bg-[#0d111a] p-1 border border-[#242938]">
            <button
              type="button"
              onClick={() => setHistoryTab('h2h')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium ${
                historyTab === 'h2h' ? 'bg-[#21e786]/20 text-[#21e786]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>H2H ({m.h2h_matches?.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('recent')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium ${
                historyTab === 'recent' ? 'bg-[#21e786]/20 text-[#21e786]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Recent Matches</span>
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium ${
                historyTab === 'table' ? 'bg-[#21e786]/20 text-[#21e786]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>League Table ({m.league_table?.length ?? 0})</span>
            </button>
          </div>
        </div>

        {historyTab === 'h2h' ? (
          renderHistoryList(
            m.h2h_matches,
            'No prior head-to-head meetings recorded yet in local Cricket history.',
          )
        ) : historyTab === 'recent' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-emerald-400">{m.home_team.name} Recent</h3>
              {renderHistoryList(m.home_recent_matches, 'No recent matches recorded yet.')}
            </div>
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-sky-400">{m.away_team.name} Recent</h3>
              {renderHistoryList(m.away_recent_matches, 'No recent matches recorded yet.')}
            </div>
          </div>
        ) : !m.league_table || m.league_table.length === 0 ? (
          <p className="text-xs text-slate-400 py-3">
            No completed league standings recorded yet for {m.league.name}.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#242938] bg-[#0e121b]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#242938] text-[10px] uppercase text-slate-400 bg-[#141925]">
                  <th className="py-2 px-3">#</th>
                  <th className="py-2 px-3">Team</th>
                  <th className="py-2 px-2 text-center">P</th>
                  <th className="py-2 px-2 text-center">W</th>
                  <th className="py-2 px-2 text-center">L</th>
                  <th className="py-2 px-3 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2030]">
                {m.league_table.map((row) => (
                  <tr
                    key={row.team_name}
                    className={
                      row.is_home_team
                        ? 'bg-emerald-500/10'
                        : row.is_away_team
                        ? 'bg-sky-500/10'
                        : ''
                    }
                  >
                    <td className="py-2 px-3 font-mono text-slate-400">{row.rank}</td>
                    <td className="py-2 px-3 font-semibold text-white">{row.team_name}</td>
                    <td className="py-2 px-2 text-center font-mono text-slate-300">{row.played}</td>
                    <td className="py-2 px-2 text-center font-mono text-emerald-400">{row.won}</td>
                    <td className="py-2 px-2 text-center font-mono text-rose-400">{row.lost}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-[#21e786]">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
