import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, GitCommit, ArrowUpRight } from 'lucide-react';
import { API_BASE_URL } from '../../api/client';

export const Footer: React.FC = () => {
  const { data: versionInfo } = useQuery({
    queryKey: ['app-version'],
    queryFn: async () => {
      const root = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
      const res = await fetch(`${root}/version`);
      if (!res.ok) return null;
      return res.json();
    },
    staleTime: 300_000,
  });

  const version = versionInfo?.version || '2.8.0';
  const commit = versionInfo?.commit || '5bd939f';
  const buildNum = versionInfo?.build_number ? `Build #${versionInfo.build_number}` : 'Build #260';
  const phase = versionInfo?.phase || 'Phase 43 · Global Power Rankings, Multi-Continent Leagues & Frozen Track Record';

  return (
    <footer className="w-full border-t border-[#2A2A32] bg-[#0B0B0D] py-6 text-xs text-slate-500 font-sans mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-slate-400">
          <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          <p className="text-[11px] leading-relaxed">
            <strong className="font-semibold text-slate-300">Analytical Disclaimer:</strong> TacticX is a deterministic multi-sport intelligence platform providing objective model probabilities, expected goal/run rates, and market consensus. Strictly no betting execution, wagering advice, or guaranteed outcomes.
          </p>
        </div>
        <Link
          to="/releases"
          className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono text-slate-400 shrink-0 group hover:text-white transition-colors"
          title="View detailed version & build updates"
        >
          <span className="px-2 py-0.5 rounded bg-[#141821] border border-[#242938] group-hover:border-[#FEE100]/50 text-[#FEE100] font-semibold inline-flex items-center gap-1 transition-colors">
            v{version} · {buildNum}
            <ArrowUpRight className="w-3 h-3" />
          </span>
          <span className="flex items-center gap-1">
            <GitCommit className="w-3.5 h-3.5" />
            {commit}
          </span>
          <span>•</span>
          <span className="text-slate-500 group-hover:text-slate-300 transition-colors">{phase}</span>
        </Link>
      </div>
    </footer>
  );
};
