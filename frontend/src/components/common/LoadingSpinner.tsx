import React, { useEffect, useState } from 'react';
import { Sparkles, Clock } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface LoadingSpinnerProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showFact?: boolean;
  compact?: boolean;
}

const FOOTBALL_QUANT_FACTS: string[] = [
  'Dixon-Coles adjustment corrects low-scoring draws (0-0, 1-1, 1-0, 0-1) that standard independent Poisson models underpredict by ~6%.',
  'Teams playing on fewer than 72 hours recovery convert roughly 7% fewer expected goals due to late-second-half pressing fatigue.',
  'Closing Line Value (CLV) predicts long-term betting ROI far more reliably over 100+ bets than short-term win-rate streaks.',
  'Across major European leagues, roughly 56% of matches see at least one goal scored in the 2nd half after a 0-0 or 1-goal 1st half.',
  'Quarter-Kelly sizing keeps drawdown risk ~75% smaller than full Kelly while still capturing over 55% of long-run bankroll growth.',
  'A red card between minutes 20 and 65 raises remaining expected total goals by ~22% on average as defensive compact shape breaks down.',
  'Vig-free (devigged) bookmaker prices reveal true implied probabilities hidden inside the 4%–7% sportsbook overround.',
  'Cup knockout ties (Copa del Rey, DFB-Pokal, Champions League) show lower regular-time home-field advantage than domestic league campaigns.',
];

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  label = 'Loading TacticX Match Intelligence...',
  size = 'md',
  className,
  showFact = true,
  compact = false,
}) => {
  const [factIndex, setFactIndex] = useState<number>(() =>
    Math.floor(Math.random() * FOOTBALL_QUANT_FACTS.length)
  );
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  useEffect(() => {
    const factTimer = setInterval(() => {
      setFactIndex((prev) => (prev + 1) % FOOTBALL_QUANT_FACTS.length);
    }, 4500);
    const secTimer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => {
      clearInterval(factTimer);
      clearInterval(secTimer);
    };
  }, []);

  if (compact || size === 'sm') {
    return (
      <div
        role="status"
        aria-label={label}
        className={cn('inline-flex items-center gap-2.5 text-slate-400', className)}
      >
        <span className="relative flex h-4 w-4">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C2FF38] opacity-50" />
          <span className="relative inline-flex rounded-full h-4 w-4 border-2 border-[#C2FF38] border-t-transparent animate-spin" />
        </span>
        {label && <span className="text-xs font-mono text-slate-400">{label}</span>}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        'flex flex-col items-center justify-center py-10 px-4 gap-5 text-center w-full max-w-xl mx-auto',
        className
      )}
    >
      {/* Tactical Pitch Radar + Orbiting Ball Animation */}
      <div className="relative w-20 h-20 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-[#C2FF38]/25 animate-ping [animation-duration:2.2s]" />
        <div className="absolute inset-1.5 rounded-full border-2 border-dashed border-[#C2FF38]/40 animate-spin [animation-duration:7s]" />
        <div className="absolute inset-3.5 rounded-full border-2 border-t-[#C2FF38] border-r-cyan-400/60 border-b-transparent border-l-transparent animate-spin [animation-duration:1.1s]" />
        <div className="relative w-9 h-9 rounded-full bg-[#121923] border border-[#C2FF38]/50 shadow-[0_0_20px_rgba(33,231,134,0.28)] flex items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#C2FF38]" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="12" r="9" />
            <polygon points="12,7 15.8,9.8 14.3,14.2 9.7,14.2 8.2,9.8" fill="currentColor" fillOpacity="0.25" />
            <line x1="12" y1="3" x2="12" y2="7" />
            <line x1="20.5" y1="9.2" x2="15.8" y2="9.8" />
            <line x1="17.3" y1="19.2" x2="14.3" y2="14.2" />
            <line x1="6.7" y1="19.2" x2="9.7" y2="14.2" />
            <line x1="3.5" y1="9.2" x2="8.2" y2="9.8" />
          </svg>
        </div>
      </div>

      {/* Primary Status & Shimmer Progress Bar */}
      <div className="w-full max-w-sm space-y-2">
        <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-sans font-semibold text-white">
          <span>{label}</span>
          <span className="text-[11px] font-mono text-[#C2FF38]">{elapsedSec}s</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#151c28] overflow-hidden border border-[#232b3d]">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#C2FF38]/30 via-[#C2FF38] to-cyan-400 animate-[pulse_1.4s_ease-in-out_infinite] translate-x-1/2" />
        </div>
        {elapsedSec >= 3 && (
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono text-amber-300/90 pt-0.5">
            <Clock className="w-3 h-3 shrink-0" />
            <span>
              Syncing live multi-league schedules, DraftKings prices &amp; Poisson score matrices
              {elapsedSec >= 6 ? ' (free cloud servers also take ~20–40s to wake if idle)' : '...'}
            </span>
          </div>
        )}
      </div>

      {/* Rotating Fact Below Animation */}
      {showFact && (
        <div className="w-full rounded-xl border border-[#232b3d] bg-[#111622]/90 px-4 py-3 text-left shadow-lg">
          <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#C2FF38] mb-1">
            <Sparkles className="w-3 h-3" />
            <span>Match Intelligence Fact</span>
          </div>
          <p className="text-xs font-sans text-slate-300 leading-relaxed">
            {FOOTBALL_QUANT_FACTS[factIndex]}
          </p>
        </div>
      )}
    </div>
  );
};
