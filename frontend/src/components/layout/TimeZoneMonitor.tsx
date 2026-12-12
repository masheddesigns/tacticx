import React, { useEffect, useRef, useState } from 'react';
import { Clock, ChevronDown, Check, Globe } from 'lucide-react';
import { useTimeZone } from '../../context/TimeZoneContext';

function formatLiveClock(timeZone: string): string {
  try {
    return new Date().toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    });
  } catch {
    return '--:--';
  }
}

export const TimeZoneMonitor: React.FC = () => {
  const { timeZone, shortLabel, setTimeZone, availableTimeZones } = useTimeZone();
  const [open, setOpen] = useState(false);
  const [liveTime, setLiveTime] = useState(() => formatLiveClock(timeZone));
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLiveTime(formatLiveClock(timeZone));
    const timer = window.setInterval(() => {
      setLiveTime(formatLiveClock(timeZone));
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [timeZone]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#141417] hover:bg-[#1A1A1F] border border-[#2A2A32] hover:border-[#C2FF38]/40 text-xs font-mono transition-colors"
        title={`Active Fixture Timezone: ${shortLabel} (${timeZone})`}
        aria-label={`Fixture timezone ${shortLabel}`}
        aria-expanded={open}
      >
        <Clock className="w-3.5 h-3.5 text-[#C2FF38] shrink-0" />
        <span className="text-[11px] font-bold text-[#C2FF38]">{shortLabel}</span>
        <span className="hidden md:inline text-[11px] text-slate-300">{liveTime}</span>
        <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-64 rounded-xl bg-[#141417] border border-[#2A2A32] shadow-2xl z-50 overflow-hidden"
          role="menu"
        >
          <div className="px-3 py-2 border-b border-[#2A2A32] bg-[#0B101C]/60 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Globe className="w-3.5 h-3.5 text-[#C2FF38]" />
              <span>Fixture Timezone</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500">{liveTime} {shortLabel}</span>
          </div>
          <div className="p-1.5 space-y-0.5">
            {availableTimeZones.map((opt) => {
              const active = timeZone === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setTimeZone(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition-colors ${
                    active
                      ? 'bg-[#C2FF38]/15 text-[#C2FF38] border border-[#C2FF38]/30'
                      : 'text-slate-300 hover:bg-[#1C1C22] hover:text-white border border-transparent'
                  }`}
                  role="menuitem"
                >
                  <div>
                    <div className="font-semibold flex items-center gap-1.5">
                      <span>{opt.shortLabel}</span>
                      <span className="text-[10px] font-mono text-slate-400">{formatLiveClock(opt.value)}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">{opt.label}</div>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-[#C2FF38] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
