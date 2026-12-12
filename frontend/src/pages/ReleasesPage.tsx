import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, ChevronDown, GitCommit, Layers, Sparkles, Tag } from 'lucide-react';
import { API_BASE_URL } from '../api/client';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

interface BuildEntry {
  build_number?: string;
  commit: string;
  date: string;
  summary: string;
}

interface ReleaseMilestone {
  version: string;
  phase: string;
  date: string;
  build_range?: string;
  highlights: string[];
  builds?: BuildEntry[];
}

interface ReleasesPayload {
  current: {
    version: string;
    phase: string;
    build_number: string;
    commit: string;
    build_date: string;
    environment: string;
  };
  milestones: ReleaseMilestone[];
  builds: BuildEntry[];
}

export const ReleasesPage: React.FC = () => {
  const [selectedVersion, setSelectedVersion] = useState<string>('ALL');
  const [expandedBuilds, setExpandedBuilds] = useState<Record<string, boolean>>({ '2.8.0': true });

  const { data, isLoading, isError } = useQuery<ReleasesPayload>({
    queryKey: ['app-releases'],
    queryFn: async () => {
      const base = API_BASE_URL.replace(/\/+$/, '');
      const res = await fetch(`${base}/releases`);
      if (!res.ok) throw new Error('Failed to load release notes');
      return res.json();
    },
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <LoadingSpinner label="Loading version-wise builds & changelogs..." />
      </div>
    );
  }

  const current = data?.current;
  const milestones = data?.milestones || [];
  const visibleMilestones =
    selectedVersion === 'ALL' ? milestones : milestones.filter((m) => m.version === selectedVersion);

  const toggleBuilds = (ver: string) => {
    setExpandedBuilds((prev) => ({ ...prev, [ver]: !prev[ver] }));
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2A2A32] pb-5">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-[#C2FF38] mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
          <div className="flex items-center gap-2 text-[#C2FF38] text-xs font-mono uppercase tracking-wider mb-1">
            <Tag className="w-4 h-4" />
            <span>Release Notes &amp; Build History</span>
          </div>
          <h1 className="text-2xl font-bold text-white">TacticX Version-Wise Builds &amp; Changelogs</h1>
          <p className="text-xs text-slate-400 mt-1">
            Every release milestone, engine upgrade, and per-build commit log organized by version.
          </p>
        </div>

        {current && (
          <div className="rounded-xl border border-[#C2FF38]/35 bg-[#141821] px-4 py-3 space-y-1 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono font-bold text-[#C2FF38]">
                v{current.version} · Build #{current.build_number}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#0B101C] text-emerald-300 border border-emerald-500/30 uppercase">
                {current.environment}
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-300">{current.phase}</div>
            <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-1">
                <GitCommit className="w-3 h-3" />
                {current.commit}
              </span>
              <span>•</span>
              <span>{current.build_date}</span>
            </div>
          </div>
        )}
      </div>

      {/* Version Filter Pills */}
      {milestones.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedVersion('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
              selectedVersion === 'ALL'
                ? 'bg-[#C2FF38] text-[#0B101C] border-[#C2FF38]'
                : 'bg-[#141417] text-slate-300 border-[#2A2A32] hover:text-white'
            }`}
          >
            All Versions ({milestones.length})
          </button>
          {milestones.map((m) => (
            <button
              key={m.version}
              type="button"
              onClick={() => {
                setSelectedVersion(m.version);
                setExpandedBuilds((prev) => ({ ...prev, [m.version]: true }));
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                selectedVersion === m.version
                  ? 'bg-[#C2FF38]/15 text-[#C2FF38] border-[#C2FF38]/40'
                  : 'bg-[#141417] text-slate-400 border-[#2A2A32] hover:text-white'
              }`}
            >
              v{m.version}
              {m.builds?.length ? ` (${m.builds.length})` : ''}
            </button>
          ))}
        </div>
      )}

      {isError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4 text-xs text-rose-300 font-mono">
          Unable to load release changelog from backend (`/api/v1/releases`).
        </div>
      )}

      {/* Version-Wise Milestones & Builds */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Sparkles className="w-4 h-4 text-[#C2FF38]" />
          <span>Version Milestones &amp; Build Logs</span>
        </div>

        <div className="space-y-5">
          {visibleMilestones.map((m, idx) => {
            const verBuilds = m.builds || [];
            const isOpen = !!expandedBuilds[m.version];
            return (
              <div
                key={m.version}
                className={`rounded-2xl border p-5 space-y-4 ${
                  idx === 0 && selectedVersion === 'ALL'
                    ? 'border-[#C2FF38]/40 bg-gradient-to-br from-[#141824] via-[#10141f] to-[#0B101C]'
                    : 'border-[#2A2A32] bg-[#141417]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold ${
                        idx === 0 && selectedVersion === 'ALL'
                          ? 'bg-[#C2FF38] text-[#0B101C]'
                          : 'bg-[#1D1D22] text-slate-200 border border-[#2A2A32]'
                      }`}
                    >
                      v{m.version}
                    </span>
                    <span className="text-sm font-bold text-white">{m.phase}</span>
                    {m.build_range && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#0B101C] text-cyan-300 border border-cyan-500/30">
                        {m.build_range}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-slate-400">{m.date}</span>
                </div>

                <ul className="space-y-1.5">
                  {m.highlights.map((h, hIdx) => (
                    <li key={hIdx} className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C2FF38] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                {verBuilds.length > 0 && (
                  <div className="pt-2 border-t border-[#232b3d]">
                    <button
                      type="button"
                      onClick={() => toggleBuilds(m.version)}
                      className="flex items-center justify-between w-full text-left text-xs font-mono text-slate-300 hover:text-[#C2FF38] py-1 transition-colors"
                    >
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Layers className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Builds &amp; Commit Logs for v{m.version} ({verBuilds.length})</span>
                      </span>
                      <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="mt-2 rounded-xl border border-[#242938] bg-[#0B101C] divide-y divide-[#1c212e] overflow-hidden">
                        {verBuilds.map((b, bIdx) => (
                          <div
                            key={`${b.commit}-${bIdx}`}
                            className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {b.build_number && (
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#141821] text-cyan-300 border border-cyan-500/25 shrink-0">
                                  #{b.build_number}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#141417] border border-[#2A2A32] text-[10px] font-mono text-[#C2FF38] shrink-0">
                                <GitCommit className="w-3 h-3" />
                                {b.commit}
                              </span>
                              <span className="text-slate-200 truncate">{b.summary}</span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500 shrink-0">{b.date}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
