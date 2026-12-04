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
  Sparkles,
} from 'lucide-react';
import { useReadyProbe, useUpcomingMatches } from '../../api/queries';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const isCricket = location.pathname.startsWith('/cricket');
  const searchParams = new URLSearchParams(location.search);
  const currentScope = searchParams.get('scope') || 'all';
  const currentFormat = searchParams.get('format') || 'all';

  const { data: ready } = useReadyProbe();
  const { data: upcoming } = useUpcomingMatches(72);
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

  const cricketSubTabs = [
    {
      to: '/cricket',
      label: 'All Cricket',
      icon: Trophy,
      active: isCricket && currentScope === 'all' && currentFormat === 'all',
    },
    {
      to: '/cricket?scope=international',
      label: 'International',
      icon: Globe,
      active: isCricket && currentScope === 'international',
    },
    {
      to: '/cricket?scope=major_domestic',
      label: 'Main Domestic',
      icon: Flame,
      active: isCricket && currentScope === 'major_domestic',
    },
    {
      to: '/cricket?format=TEST',
      label: 'Test / FC',
      icon: Calendar,
      active: isCricket && currentFormat === 'TEST',
    },
    {
      to: '/cricket?format=ODI',
      label: 'ODI / List A',
      icon: Activity,
      active: isCricket && currentFormat === 'ODI',
    },
    {
      to: '/cricket?format=T20',
      label: 'T20 / T20I',
      icon: BarChart2,
      active: isCricket && currentFormat === 'T20',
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
    <header className="sticky top-0 z-40 w-full border-b border-[#242938] bg-[#0e1015]/95 backdrop-blur-md">
      {/* Row 1: Brand + Top-Level Sport Sections + Engine Status */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <NavLink
              to="/"
              className="flex items-center gap-2.5 focus:outline-none focus:ring-1 focus:ring-[#21e786] rounded-lg p-1"
            >
              <div className="w-8 h-8 rounded-lg bg-[#21e786]/10 border border-[#21e786]/30 flex items-center justify-center text-[#21e786] font-bold text-base shadow-sm">
                TX
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5 font-sans">
                  TacticX
                  <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-[#1e222e] text-slate-400 font-medium border border-[#242938]">
                    v1.7
                  </span>
                </span>
                <span className="text-[10px] text-slate-400 font-sans hidden sm:block">
                  Multi-Sport Match Intelligence
                </span>
              </div>
            </NavLink>

            {/* Primary Sport Sections */}
            <nav
              className="flex items-center gap-1.5 pl-4 border-l border-[#242938]"
              aria-label="Sport Sections"
            >
              <Link
                to="/"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold font-sans transition-all ${
                  !isCricket
                    ? 'bg-[#21e786]/15 text-[#21e786] border border-[#21e786]/35 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#161922] border border-transparent'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Football</span>
              </Link>

              <Link
                to="/cricket"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold font-sans transition-all ${
                  isCricket
                    ? 'bg-[#21e786]/15 text-[#21e786] border border-[#21e786]/35 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#161922] border border-transparent'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Cricket</span>
              </Link>

              <span
                title="Basketball intelligence (NBA, EuroLeague, FIBA) coming soon"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 bg-[#141821] border border-[#1f2433] cursor-not-allowed"
              >
                <span>Basketball</span>
                <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                  Soon
                </span>
              </span>

              <span
                title="Tennis intelligence (ATP, WTA, Grand Slams) coming soon"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 bg-[#141821] border border-[#1f2433] cursor-not-allowed"
              >
                <span>Tennis</span>
                <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                  Soon
                </span>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#161922] border border-[#242938] text-xs font-mono">
              <span
                className={`w-2 h-2 rounded-full ${
                  isHealthy ? 'bg-[#21e786] shadow-[0_0_8px_rgba(33,231,134,0.7)]' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] text-slate-300">
                Engine: {isHealthy ? 'Operational' : 'Degraded'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Context-Aware Sub-Tabs for Active Sport */}
      <div className="border-t border-[#1c212e] bg-[#0b0e14]/95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav
            className="flex items-center gap-1.5 py-2 overflow-x-auto no-scrollbar"
            aria-label={isCricket ? 'Cricket Sub-Navigation' : 'Football Sub-Navigation'}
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
                          ? 'bg-[#1e222e] text-[#21e786] border border-[#242938] font-semibold'
                          : 'text-slate-400 hover:text-white hover:bg-[#161922]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </Link>
                  );
                })}
                <a
                  href="#cricket-slips"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-[#21e786] hover:bg-[#161922] transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Slips &amp; Live Picks</span>
                </a>
                <a
                  href="#cricket-futures"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-amber-300 hover:bg-[#161922] transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Title &amp; Top 4</span>
                </a>
                <a
                  href="#cricket-tournaments"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-slate-400 hover:text-white hover:bg-[#161922] transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-amber-300" />
                  <span>Tournaments</span>
                </a>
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
                            ? 'bg-[#1e222e] text-[#21e786] border border-[#242938] font-semibold'
                            : 'text-slate-400 hover:text-white hover:bg-[#161922]'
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
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-slate-400 hover:text-white hover:bg-[#161922] transition-colors"
                >
                  <Clock className="w-3.5 h-3.5 text-[#21e786]" />
                  <span>Upcoming</span>
                  {upcomingCount > 0 && (
                    <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full bg-fotmob-green/10 text-fotmob-green border border-fotmob-green/30 font-semibold">
                      {upcomingCount}
                    </span>
                  )}
                </NavLink>

                <a
                  href="/#football-futures"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap text-amber-300 hover:bg-[#161922] transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Title &amp; Top 4</span>
                </a>

                {/* Platform & Governance Dropdown */}
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setPlatformMenuOpen(!platformMenuOpen)}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      platformMenuOpen
                        ? 'bg-[#1e222e] text-white border border-[#242938]'
                        : 'text-slate-400 hover:text-white hover:bg-[#161922]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-fotmob-blue" />
                    <span>Platform &amp; MLOps</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${platformMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {platformMenuOpen && (
                    <div className="absolute left-0 mt-2 w-72 rounded-xl bg-[#161922] border border-[#242938] shadow-2xl py-2 z-50 divide-y divide-[#242938]">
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
                              className="flex items-start gap-2.5 px-3 py-2 text-xs text-slate-300 hover:bg-[#1e222e] hover:text-white transition-colors"
                            >
                              <Icon className="w-4 h-4 text-[#21e786] mt-0.5 shrink-0" />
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
    </header>
  );
};
