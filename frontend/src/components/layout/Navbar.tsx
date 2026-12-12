import React, { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  Activity,
  Database,
  BarChart2,
  ShieldCheck,
  Terminal,
  FlaskConical,
  GitCompareArrows,
  Scale,
  Clock,
  Layers,
  ChevronDown,
  Trophy,
  Globe,
  Flame,
  Calendar,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useReadyProbe, useUpcomingMatches } from '../../api/queries';
import { API_BASE_URL } from '../../api/client';
import { TimeZoneMonitor } from './TimeZoneMonitor';
import { useTheme } from '../../context/ThemeContext';
import {
  FootballIcon,
  CricketIcon,
  BasketballIcon,
  TennisIcon,
} from '../ui/SportIcons';

export const Navbar: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const isCricket = location.pathname.startsWith('/cricket');
  const isBasketball = location.pathname.startsWith('/basketball');
  const isTennis = location.pathname.startsWith('/tennis');
  const isReleases = location.pathname.startsWith('/releases');
  const searchParams = new URLSearchParams(location.search);
  const currentScope = searchParams.get('scope') || 'all';
  const currentFormat = searchParams.get('format') || 'all';

  const { data: ready } = useReadyProbe();
  const { data: upcoming } = useUpcomingMatches(72);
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
  const appVersion = versionInfo?.version || '2.8.0';
  const isHealthy = ready?.status === 'ok' || ready?.checks?.database === 'ok';
  const upcomingCount = upcoming?.data?.length || 0;

  const [platformMenuOpen, setPlatformMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setPlatformMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const footballSubTabs = [
    { to: '/', label: 'Matches', icon: Database, end: true },
    { to: '/matches', label: 'Explorer', icon: BarChart2, end: false },
    { to: '/teams', label: 'Clubs', icon: Activity, end: false },
  ];

  const currentTab = searchParams.get('tab') || 'fixtures';
  const cricketSubTabs = [
    {
      to: '/cricket',
      label: 'All Fixtures',
      icon: Trophy,
      active: isCricket && currentTab === 'fixtures' && currentScope === 'all' && currentFormat === 'all',
    },
    {
      to: '/cricket?scope=international',
      label: 'International',
      icon: Globe,
      active: isCricket && currentTab === 'fixtures' && currentScope === 'international',
    },
    {
      to: '/cricket?scope=major_domestic',
      label: 'Main Domestic',
      icon: Flame,
      active: isCricket && currentTab === 'fixtures' && currentScope === 'major_domestic',
    },
    {
      to: '/cricket?format=TEST',
      label: 'Test / FC',
      icon: Calendar,
      active: isCricket && currentTab === 'fixtures' && currentFormat === 'TEST',
    },
    {
      to: '/cricket?format=ODI',
      label: 'ODI / List A',
      icon: Activity,
      active: isCricket && currentTab === 'fixtures' && currentFormat === 'ODI',
    },
    {
      to: '/cricket?format=T20',
      label: 'T20 / T20I',
      icon: BarChart2,
      active: isCricket && currentTab === 'fixtures' && currentFormat === 'T20',
    },
    {
      to: '/cricket?tab=slips',
      label: 'Slips & Live Picks',
      icon: Sparkles,
      active: isCricket && currentTab === 'slips',
    },
    {
      to: '/cricket?tab=futures',
      label: 'Title & Top 4',
      icon: Trophy,
      active: isCricket && currentTab === 'futures',
    },
  ];

  const platformTools = [
    { to: '/system', label: 'System & Sources', icon: ShieldCheck, desc: 'Provider health and data acquisition' },
    { to: '/monitoring', label: 'Monitoring', icon: Activity, desc: 'Model performance and drift tracking' },
    { to: '/research', label: 'Research Lab', icon: FlaskConical, desc: 'Controlled candidate experiments' },
    { to: '/validation', label: 'Validation Gates', icon: ShieldCheck, desc: 'Real-world evidence validation' },
    { to: '/evidence', label: 'Evidence Audit', icon: Scale, desc: 'Cohort performance evidence' },
    { to: '/shadow', label: 'Shadow Models', icon: GitCompareArrows, desc: 'Champion vs challenger parallel runs' },
    { to: '/model-governance', label: 'Model Governance', icon: ShieldCheck, desc: 'Model promotions and registry' },
    { to: '/operations', label: 'Job Operations', icon: Terminal, desc: 'Distributed locks and job schedulers' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-surface-border">
      {/* Row 1: Squawka-style dark header (#0B101C) + Brand + Sport Sections + Engine Status + Theme Toggle */}
      <div className="sq-navbar-row1 bg-[#0B101C] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-14 items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-5 min-w-0 flex-1">
              <NavLink
                to="/"
                className="flex items-center gap-2.5 focus:outline-none focus:ring-1 focus:ring-brand-500 rounded-lg p-1"
              >
                <img
                  src="/icon.svg"
                  alt="TacticX"
                  className="w-8 h-8 rounded-lg shadow-sm shrink-0"
                  width={32}
                  height={32}
                />
                <div className="flex flex-col">
                  <span className="font-display font-extrabold text-base tracking-[-0.02em] text-white flex items-center gap-1.5 uppercase">
                    TacticX
                    <span className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1E222B] text-slate-300 font-medium border border-[#2A303C]">
                      v{appVersion}
                    </span>
                  </span>
                  <span className="text-[10px] text-slate-400 font-sans hidden sm:block">
                    Multi-Sport Match Intelligence
                  </span>
                </div>
              </NavLink>

              {/* Primary Sport Sections */}
              <nav
                className="flex items-center gap-1 sm:gap-1.5 pl-2 sm:pl-4 border-l border-[#2A303C] overflow-x-auto no-scrollbar min-w-0"
                aria-label="Sport Sections"
              >
                <Link
                  to="/"
                  className={`sq-tab-text flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold font-sans whitespace-nowrap transition-all ${
                    !isCricket && !isBasketball && !isTennis
                      ? 'bg-[#C2FF38] text-[#0B101C] shadow-sm font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-[#1E222B] border border-transparent'
                  }`}
                >
                  <FootballIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Football</span>
                </Link>

                <Link
                  to="/cricket"
                  className={`sq-tab-text flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold font-sans whitespace-nowrap transition-all ${
                    isCricket
                      ? 'bg-[#C2FF38] text-[#0B101C] shadow-sm font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-[#1E222B] border border-transparent'
                  }`}
                >
                  <CricketIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Cricket</span>
                </Link>

                <Link
                  to="/basketball"
                  className={`sq-tab-text flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold font-sans whitespace-nowrap transition-all ${
                    isBasketball
                      ? 'bg-[#C2FF38] text-[#0B101C] shadow-sm font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-[#1E222B] border border-transparent'
                  }`}
                >
                  <BasketballIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Basketball</span>
                </Link>

                <Link
                  to="/tennis"
                  className={`sq-tab-text flex items-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold font-sans whitespace-nowrap transition-all ${
                    isTennis
                      ? 'bg-[#C2FF38] text-[#0B101C] shadow-sm font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-[#1E222B] border border-transparent'
                  }`}
                >
                  <TennisIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Tennis</span>
                </Link>
              </nav>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="hidden md:block">
                <TimeZoneMonitor />
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 px-2.5 py-1.5 rounded-lg bg-[#1E222B] border border-[#2A303C] text-xs font-semibold text-slate-200 hover:border-brand-500/60 transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-brand-400" />
                )}
                <span className="hidden md:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
              </button>

              <div className="sm:hidden flex items-center justify-center w-7 h-7 rounded-lg bg-[#1E222B] border border-[#2A303C]" title={isHealthy ? 'Engine: Operational' : 'Engine: Degraded'}>
                <span
                  className={`w-2 h-2 rounded-full ${
                    isHealthy ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#1E222B] border border-[#2A303C] text-xs font-mono">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isHealthy ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-[11px] text-slate-200">
                  Engine: {isHealthy ? 'Operational' : 'Degraded'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Context-Aware Sub-Tabs for Active Sport (hidden on /releases) */}
      {!isReleases && (
      <div className={`border-t border-surface-border bg-surface-card/95 ${isCricket || isBasketball || isTennis ? 'block' : 'hidden md:block'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav
            className="flex items-center gap-1.5 py-2 overflow-x-auto no-scrollbar"
            aria-label={isCricket ? 'Cricket Sub-Navigation' : isBasketball ? 'Basketball Sub-Navigation' : isTennis ? 'Tennis Sub-Navigation' : 'Football Sub-Navigation'}
          >
            {isCricket ? (
              <>
                {cricketSubTabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <Link
                      key={tab.to}
                      to={tab.to}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        tab.active
                          ? 'bg-[#1D1D22] text-[#C2FF38] border border-[#2A2A32] font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-[#141417]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </Link>
                  );
                })}
              </>
            ) : isBasketball ? (
              <>
                {[
                  {
                    to: '/basketball',
                    label: 'All Fixtures',
                    icon: Trophy,
                    active: isBasketball && currentTab === 'fixtures' && !searchParams.get('league'),
                  },
                  {
                    to: '/basketball?league=nba',
                    label: 'NBA',
                    icon: Flame,
                    active: isBasketball && currentTab === 'fixtures' && searchParams.get('league') === 'nba',
                  },
                  {
                    to: '/basketball?league=euroleague',
                    label: 'EuroLeague',
                    icon: Globe,
                    active: isBasketball && currentTab === 'fixtures' && searchParams.get('league') === 'euroleague',
                  },
                  {
                    to: '/basketball?tab=slips',
                    label: 'Slips & Live Picks',
                    icon: Sparkles,
                    active: isBasketball && currentTab === 'slips',
                  },
                  {
                    to: '/basketball?tab=standings',
                    label: 'Standings',
                    icon: BarChart2,
                    active: isBasketball && currentTab === 'standings',
                  },
                  {
                    to: '/basketball?tab=tournaments',
                    label: 'Leagues',
                    icon: Calendar,
                    active: isBasketball && currentTab === 'tournaments',
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <Link
                      key={tab.to}
                      to={tab.to}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        tab.active
                          ? 'bg-[#1D1D22] text-[#C2FF38] border border-[#2A2A32] font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-[#141417]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </Link>
                  );
                })}
              </>
            ) : isTennis ? (
              <>
                {[
                  { to: '/tennis', label: 'All Matches', icon: Trophy, active: isTennis && currentTab === 'fixtures' && !searchParams.get('tour') },
                  { to: '/tennis?tour=atp', label: 'ATP Tour', icon: Flame, active: isTennis && currentTab === 'fixtures' && searchParams.get('tour') === 'atp' },
                  { to: '/tennis?tour=wta', label: 'WTA Tour', icon: Globe, active: isTennis && currentTab === 'fixtures' && searchParams.get('tour') === 'wta' },
                  { to: '/tennis?tab=slips', label: 'Slips & Live Picks', icon: Sparkles, active: isTennis && currentTab === 'slips' },
                  { to: '/tennis?tab=ledger', label: 'Ledger', icon: BarChart2, active: isTennis && currentTab === 'ledger' },
                  { to: '/tennis?tab=tours', label: 'Tours', icon: Calendar, active: isTennis && currentTab === 'tours' },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <Link
                      key={tab.to}
                      to={tab.to}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        tab.active
                          ? 'bg-[#1D1D22] text-[#C2FF38] border border-[#2A2A32] font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-[#141417]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </Link>
                  );
                })}
              </>
            ) : (
              <>
                {footballSubTabs.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                          isActive
                            ? 'bg-[#1D1D22] text-[#C2FF38] border border-[#2A2A32] font-semibold'
                            : 'text-slate-400 hover:text-white hover:bg-[#141417]'
                        }`
                      }
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}

                <NavLink
                  to="/matches?status=SCHEDULED"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-slate-400 hover:text-white hover:bg-[#141417] transition-colors"
                >
                  <Clock className="w-3.5 h-3.5 text-[#C2FF38]" />
                  <span>Upcoming</span>
                  {upcomingCount > 0 && (
                    <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full bg-[#C2FF38]/10 text-[#C2FF38] border border-[#C2FF38]/30 font-semibold">
                      {upcomingCount}
                    </span>
                  )}
                </NavLink>

                <a
                  href="/#football-futures"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-amber-300 hover:bg-[#141417] transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Title &amp; Top 4</span>
                </a>

                <Link
                  to="/teams?view=rankings"
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    location.pathname.startsWith('/teams') && searchParams.get('view') === 'rankings'
                      ? 'bg-surface-cardMuted text-brand-500 border border-surface-border font-semibold'
                      : 'text-cyan-700 dark:text-cyan-300 hover:text-slate-900 dark:hover:text-white hover:bg-surface-cardMuted'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Power Rankings</span>
                </Link>

                {/* Platform & Governance Dropdown */}
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setPlatformMenuOpen(!platformMenuOpen)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      platformMenuOpen
                        ? 'bg-[#1D1D22] text-white border border-[#2A2A32]'
                        : 'text-slate-400 hover:text-white hover:bg-[#141417]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-[#3b82f6]" />
                    <span>Platform &amp; MLOps</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${platformMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {platformMenuOpen && (
                    <div className="absolute left-0 mt-2 w-72 rounded-xl bg-[#141417] border border-[#2A2A32] shadow-2xl py-2 z-50 divide-y divide-[#2A2A32]">
                      <div className="px-3 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                        Platform Engineering &amp; Governance
                      </div>
                      <div className="py-1">
                        {platformTools.map((tool) => {
                          const Icon = tool.icon;
                          return (
                            <Link
                              key={tool.to}
                              to={tool.to}
                              onClick={() => setPlatformMenuOpen(false)}
                              className="flex items-start gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-[#1D1D22] hover:text-white transition-colors"
                            >
                              <Icon className="w-4 h-4 text-[#C2FF38] mt-0.5 shrink-0" />
                              <div>
                                <div className="font-medium text-white">{tool.label}</div>
                                <div className="text-[10px] text-slate-400 font-sans">{tool.desc}</div>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </nav>
        </div>
      </div>
      )}
    </header>
  );
};
