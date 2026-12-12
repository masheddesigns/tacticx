import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart2,
  Clock,
  Database,
  FlaskConical,
  GitCompareArrows,
  Layers,
  Moon,
  MoreHorizontal,
  Scale,
  ShieldCheck,
  Sun,
  Terminal,
  Trophy,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import {
  CricketIcon,
  BasketballIcon,
  TennisIcon,
} from '../ui/SportIcons';

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const path = location.pathname;
  const isHome = path === '/';
  const isExplorer = path.startsWith('/matches');
  const isCricket = path.startsWith('/cricket');
  const isTeams = path.startsWith('/teams');
  const isMoreRoute =
    path.startsWith('/basketball') ||
    path.startsWith('/system') ||
    path.startsWith('/monitoring') ||
    path.startsWith('/research') ||
    path.startsWith('/validation') ||
    path.startsWith('/evidence') ||
    path.startsWith('/shadow') ||
    path.startsWith('/model-governance') ||
    path.startsWith('/operations');

  const tabs = [
    { to: '/', label: 'Matches', icon: Database, active: isHome },
    { to: '/matches', label: 'Explorer', icon: BarChart2, active: isExplorer },
    { to: '/cricket', label: 'Cricket', icon: CricketIcon, active: isCricket },
    { to: '/teams', label: 'Teams', icon: Activity, active: isTeams },
  ];

  const moreLinks = [
    { to: '/basketball', label: 'Basketball', desc: 'NBA & EuroLeague matchups', icon: BasketballIcon },
    { to: '/tennis', label: 'Tennis', desc: 'ATP & WTA tours & slips', icon: TennisIcon },
    { to: '/matches?status=SCHEDULED', label: 'Upcoming Fixtures', desc: 'Next 72h schedule', icon: Clock },
    { to: '/system', label: 'System Status', desc: 'Health & database checks', icon: ShieldCheck },
    { to: '/monitoring', label: 'Monitoring', desc: 'Live drift & calibration', icon: BarChart2 },
    { to: '/research', label: 'Research Lab', desc: 'Feature & model experiments', icon: FlaskConical },
    { to: '/validation', label: 'Validation', desc: 'Walk-forward backtests', icon: Scale },
    { to: '/evidence', label: 'Evidence', desc: 'Historical accuracy logs', icon: Database },
    { to: '/shadow', label: 'Shadow Models', desc: 'Challenger evaluations', icon: GitCompareArrows },
    { to: '/model-governance', label: 'Governance', desc: 'Model registry & versions', icon: Layers },
    { to: '/operations', label: 'Operations', desc: 'Pipelines & sync jobs', icon: Terminal },
  ];

  return (
    <>
      {/* Bottom Sheet for More / Platform & Sports */}
      {moreOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMoreOpen(false)}
          />
          <div className="relative z-10 rounded-t-2xl bg-surface-card border-t border-surface-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[80vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-surface-border">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-brand-500" />
                <span className="text-sm font-bold text-slate-900 dark:text-white">Sports &amp; Platform Tools</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-cardMuted border border-surface-border text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-brand-500" />}
                  <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  className="p-2 rounded-lg bg-surface-cardMuted text-slate-600 dark:text-slate-300"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {moreLinks.map((item) => {
                const Icon = item.icon;
                const active = path === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border transition-colors active:scale-[0.98] ${
                      active
                        ? 'bg-[#C2FF38]/10 border-[#C2FF38]/40 text-[#C2FF38]'
                        : 'bg-[#0e121b] border-[#2A2A32] text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#C2FF38] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-base/95 backdrop-blur-lg border-t border-surface-border pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors active:scale-95 ${
                  tab.active ? 'text-brand-500' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.active && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-brand-500" />
                )}
                <Icon className="w-5 h-5" />
                <span>{tab.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors active:scale-95 ${
              moreOpen || isMoreRoute ? 'text-brand-500' : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {isMoreRoute && (
              <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-brand-500" />
            )}
            <MoreHorizontal className="w-5 h-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  );
};
