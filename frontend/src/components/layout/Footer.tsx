import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, GitCommit } from 'lucide-react';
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

  const commit = versionInfo?.commit || 'latest';
  const buildNum = versionInfo?.build_number ? ` · Build #${versionInfo.build_number}` : '';
  const phase = versionInfo?.phase || 'Phase 41 · Multi-Sport Basketball & Player Props';

  return (
    <footer className="w-full border-t border-[#2A2A32] bg-[#0B0B0D] py-6 text-xs text-slate-500 font-sans mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-slate-400">
          <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          <p className="text-[11px] leading-relaxed">
            <strong className="font-semibold text-slate-300">Analytical Disclaimer:</strong> TacticX is a deterministic multi-sport intelligence platform providing objective model probabilities, expected goal/run rates, and market consensus. Strictly no betting execution, wagering advice, or guaranteed outcomes.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 shrink-0">
          <span className="flex items-center gap-1">
            <GitCommit className="w-3.5 h-3.5" />
            Commit: {commit}{buildNum}
          </span>
          <span>•</span>
          <span>{phase}</span>
        </div>
      </div>
    </footer>
  );
};
