import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, GitCommit, History, Layers, Sparkles, Tag } from 'lucide-react';
import { API_BASE_URL } from '../api/client';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

interface ReleaseMilestone {
  version: string;
  phase: string;
  date: string;
  highlights: string[];
}

interface BuildEntry {
  commit: string;
  date: string;
  summary: string;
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
  const { data, isLoading } = useQuery<ReleasesPayload>({
    queryKey: ['app-releases'],
    queryFn: async () => {
      const root = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
      const res = await fetch(`${root}/releases`);
      if (!res.ok) throw new Error('Failed to load release notes');
      return res.json();
    },
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <LoadingSpinner label="Loading build & release history..." />
      </div>
    );
  }

  const current = data?.current;
  const milestones = data?.milestones || [];
  const builds = data?.builds || [];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2A2A32] pb-5">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-[#FEE100] mb-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
          <div className="flex items-center gap-2 text-[#FEE100] text-xs font-mono uppercase tracking-wider mb-1">
            <Tag className="w-4 h-4" />
            <span>Release Notes &amp; Build Updates</span>
          </div>
          <h1 className="text-2xl font-bold text-white">TacticX Version &amp; Build Changelog</h1>
          <p className="text-xs text-slate-400 mt-1">
            Detailed version milestones, engine upgrades, and per-build commit log.
          </p>
        </div>

        {current && (
          <div className="rounded-xl border border-[#FEE100]/35 bg-[#141821] px-4 py-3 space-y-1 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-mono font-bold text-[#FEE100]">
                v{current.version} · Build #{current.build_number}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#0B0B0D] text-emerald-300 border border-emerald-500/30 uppercase">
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

      {/* Release Milestones */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Sparkles className="w-4 h-4 text-[#FEE100]" />
          <span>Version Milestones</span>
        </div>

        <div className="space-y-4">
          {milestones.map((m, idx) => (
            <div
              key={m.version}
              className={`rounded-2xl border p-5 space-y-3 ${
                idx === 0
                  ? 'border-[#FEE100]/40 bg-gradient-to-br from-[#141824] via-[#10141f] to-[#0B0B0D]'
                  : 'border-[#2A2A32] bg-[#141417]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold ${
                      idx === 0
                        ? 'bg-[#FEE100] text-[#0B0B0D]'
                        : 'bg-[#1D1D22] text-slate-200 border border-[#2A2A32]'
                    }`}
                  >
                    v{m.version}
                  </span>
                  <span className="text-sm font-bold text-white">{m.phase}</span>
                </div>
                <span className="text-xs font-mono text-slate-400">{m.date}</span>
              </div>

              <ul className="space-y-1.5 pt-1">
                {m.highlights.map((h, hIdx) => (
                  <li key={hIdx} className="flex items-start gap-2 text-xs text-slate-300 leading-relaxed">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#FEE100] shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Per-Build Commit History */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <History className="w-4 h-4 text-cyan-400" />
          <span>Per-Build Updates ({builds.length} Latest Builds)</span>
        </div>

        <div className="rounded-xl border border-[#2A2A32] bg-[#141417] overflow-hidden">
          {builds.length === 0 ? (
            <div className="p-6 text-xs text-slate-400 text-center">
              Build commit history is unavailable in this environment.
            </div>
          ) : (
            <div className="divide-y divide-[#2A2A32]/60">
              {builds.map((b, bIdx) => (
                <div key={`${b.commit}-${bIdx}`} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#1a1f2c] transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0B0D] border border-[#2A2A32] text-[11px] font-mono text-[#FEE100] shrink-0">
                      <Layers className="w-3 h-3" />
                      {b.commit}
                    </span>
                    <span className="text-xs text-slate-200 truncate">{b.summary}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">{b.date}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
