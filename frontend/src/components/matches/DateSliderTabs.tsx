import React, { useRef, useEffect, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar, Radio, Sparkles, Clock } from 'lucide-react';
import { getTodayString, getDayOffsetString, formatDayDisplay, detectLocalTimeZone, getSavedTimeZone, getTimeZoneShortLabel } from '../../lib/utils';

export interface DateSliderTabsProps {
  selectedDate?: string; // YYYY-MM-DD
  onSelectDate: (date: string | undefined) => void;
  selectedStatus?: string;
  onSelectStatus?: (status: string | undefined) => void;
  timeZone?: string;
  onTimeZoneChange?: (tz: string) => void;
  liveCount?: number;
  minDate?: string;
  maxDate?: string;
}

export const DateSliderTabs: React.FC<DateSliderTabsProps> = ({
  selectedDate,
  onSelectDate,
  selectedStatus,
  onSelectStatus,
  timeZone = getSavedTimeZone(),
  onTimeZoneChange,
  liveCount = 0,
  minDate = '2026-10-01',
  maxDate = '2026-11-30',
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);

  const todayStr = useMemo(() => getTodayString(timeZone), [timeZone]);
  const yesterdayStr = useMemo(() => getDayOffsetString(-1, timeZone), [timeZone]);
  const tomorrowStr = useMemo(() => getDayOffsetString(1, timeZone), [timeZone]);

  // Generate a continuous sliding list of dates (-7 days before today to +14 days after today)
  const daysList = useMemo(() => {
    const list: Array<{
      dateStr: string;
      relativeLabel: string;
      dayMonthLabel: string;
      isToday: boolean;
      isYesterday: boolean;
      isTomorrow: boolean;
    }> = [];

    // Ensure range spans at least -7 to +14 days
    const startOffset = -7;
    const endOffset = 14;

    for (let offset = startOffset; offset <= endOffset; offset++) {
      const dateStr = getDayOffsetString(offset, timeZone);
      const isToday = dateStr === todayStr;
      const isYesterday = dateStr === yesterdayStr;
      const isTomorrow = dateStr === tomorrowStr;

      // Extract day and month in target timezone
      const parts = dateStr.split('-').map(Number);
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
      const dayNum = d.getUTCDate();
      const monthShort = d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase();
      const weekdayShort = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();

      let relativeLabel = weekdayShort;
      if (isToday) relativeLabel = 'TODAY';
      else if (isYesterday) relativeLabel = 'YESTERDAY';
      else if (isTomorrow) relativeLabel = 'TOMORROW';

      list.push({
        dateStr,
        relativeLabel,
        dayMonthLabel: `${dayNum} ${monthShort}`,
        isToday,
        isYesterday,
        isTomorrow,
      });
    }

    // If selectedDate is outside the default window, prepend or append it
    if (selectedDate && !list.some((item) => item.dateStr === selectedDate)) {
      const parts = selectedDate.split('-').map(Number);
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
      const dayNum = d.getUTCDate();
      const monthShort = d.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' }).toUpperCase();
      const weekdayShort = d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).toUpperCase();
      
      const customItem = {
        dateStr: selectedDate,
        relativeLabel: weekdayShort,
        dayMonthLabel: `${dayNum} ${monthShort}`,
        isToday: selectedDate === todayStr,
        isYesterday: selectedDate === yesterdayStr,
        isTomorrow: selectedDate === tomorrowStr,
      };

      if (selectedDate < list[0].dateStr) {
        list.unshift(customItem);
      } else {
        list.push(customItem);
      }
    }

    return list;
  }, [timeZone, todayStr, yesterdayStr, tomorrowStr, selectedDate]);

  // Center selected active tab in the sliding strip
  useEffect(() => {
    if (activeTabRef.current && scrollContainerRef.current) {
      activeTabRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [selectedDate, selectedStatus]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === 'left' ? -260 : 260;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleSelectDay = (dateStr: string) => {
    if (onSelectStatus && selectedStatus) {
      onSelectStatus(undefined);
    }
    onSelectDate(dateStr);
  };

  const handleSelectLive = () => {
    if (onSelectStatus) {
      onSelectStatus('LIVE');
    }
    onSelectDate(undefined);
  };

  const handleSelectAllUpcoming = () => {
    if (onSelectStatus) {
      onSelectStatus('SCHEDULED');
    }
    onSelectDate(undefined);
  };

  return (
    <div className="w-full bg-[#141417] border border-[#2A2A32] rounded-2xl p-2.5 sm:p-3.5 space-y-3 shadow-lg">
      {/* Top Utility Bar: Live Now, All Upcoming, Timezone, and Quick Jump */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5">
          {/* Live Matches Shortcut */}
          <button
            onClick={handleSelectLive}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-sans font-semibold transition-all ${
              selectedStatus === 'LIVE' && !selectedDate
                ? 'bg-[#ff4b4b] text-white shadow-md shadow-[#ff4b4b]/25 ring-1 ring-[#ff4b4b] font-bold'
                : 'bg-[#0B0B0D] text-rose-300 hover:bg-[#1D1D22] border border-[#ff4b4b]/30'
            }`}
            title="Show only matches currently in-play"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#ff4b4b]" />
            </span>
            <span>Live Feed</span>
            {liveCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 bg-[#ff4b4b]/20 text-rose-200 rounded-full text-[10px] font-mono border border-[#ff4b4b]/30">
                {liveCount}
              </span>
            )}
          </button>

          {/* All Upcoming */}
          <button
            onClick={handleSelectAllUpcoming}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-sans font-semibold transition-all ${
              selectedStatus === 'SCHEDULED' && !selectedDate
                ? 'bg-[#FEE100] text-[#0B0B0D] font-bold shadow-md shadow-[#FEE100]/20'
                : 'bg-[#0B0B0D] text-zinc-300 hover:text-white hover:bg-[#1D1D22] border border-[#2A2A32]'
            }`}
          >
            <Radio className={`w-3 h-3 ${selectedStatus === 'SCHEDULED' && !selectedDate ? 'text-[#0B0B0D]' : 'text-[#FEE100]'}`} />
            <span>All Upcoming</span>
          </button>
        </div>

        {/* Right side: Timezone Badge & Today Jump */}
        <div className="flex items-center gap-1.5">
          {/* Quick Return to Today if currently browsing other days */}
          {selectedDate && selectedDate !== todayStr && (
            <button
              onClick={() => handleSelectDay(todayStr)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-sans font-semibold bg-[#FEE100]/10 text-[#FEE100] hover:bg-[#FEE100]/20 border border-[#FEE100]/30 transition-all"
              title="Jump directly to today's matchday"
            >
              <Sparkles className="w-3 h-3" />
              <span>Jump to Today</span>
            </button>
          )}

          {/* Direct Calendar Date Input */}
          <div className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-sans font-medium bg-[#0B0B0D] hover:bg-[#1D1D22] border border-[#2A2A32] transition-colors cursor-pointer" title="Pick any matchday date">
            <Calendar className="w-3.5 h-3.5 text-[#FEE100] pointer-events-none" />
            <input
              type="date"
              value={selectedDate || ''}
              min={minDate}
              max={maxDate}
              onChange={(e) => {
                if (e.target.value) {
                  handleSelectDay(e.target.value);
                }
              }}
              className="bg-transparent text-zinc-200 text-xs focus:outline-none cursor-pointer [color-scheme:dark] w-24 sm:w-28 font-mono"
              title="Select custom matchday"
            />
          </div>

          {/* Timezone Indicator */}
          <div className="flex items-center gap-1 text-[11px] font-mono bg-[#0B0B0D] px-2.5 py-1.5 rounded-xl border border-[#2A2A32]">
            <Clock className="w-3 h-3 text-[#FEE100]" />
            <span className="text-[#9ca3af]">TZ:</span>
            <button
              onClick={() => {
                if (!onTimeZoneChange) return;
                const localTz = detectLocalTimeZone();
                onTimeZoneChange(timeZone === 'UTC' ? (localTz === 'UTC' ? 'Asia/Kolkata' : localTz) : 'UTC');
              }}
              className="text-[#FEE100] font-bold hover:underline"
              title={`Detected timezone: ${detectLocalTimeZone()} (click to switch between Local and UTC)`}
            >
              {getTimeZoneShortLabel(timeZone)}
            </button>
          </div>
        </div>
      </div>

      {/* Parimatch Horizontal Sliding Tabs Strip */}
      <div className="relative flex items-center group">
        {/* Left Scroll Chevron */}
        <button
          onClick={() => handleScroll('left')}
          aria-label="Scroll dates backward"
          className="absolute -left-1 z-10 p-1.5 rounded-full bg-[#1D1D22]/95 hover:bg-surface-border text-zinc-300 hover:text-white border border-[#3A3A45] shadow-lg backdrop-blur-sm transition-all opacity-80 group-hover:opacity-100 hidden sm:flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Scrollable Date Track */}
        <div
          ref={scrollContainerRef}
          className="flex items-center gap-1.5 overflow-x-auto scroll-smooth scrollbar-none py-1 px-1 sm:px-6 w-full no-scrollbar select-none"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {daysList.map((item) => {
            const isSelected = selectedDate === item.dateStr && selectedStatus !== 'LIVE';

            return (
              <button
                key={item.dateStr}
                ref={isSelected ? activeTabRef : undefined}
                onClick={() => handleSelectDay(item.dateStr)}
                className={`flex-shrink-0 flex flex-col items-center justify-center min-w-[64px] sm:min-w-[70px] h-[52px] sm:h-[56px] px-2 rounded-xl transition-all duration-150 ${
                  isSelected
                    ? 'bg-[#FEE100] text-[#0B0B0D] font-bold shadow-md shadow-[#FEE100]/25 ring-1 ring-[#FEE100] scale-[1.02]'
                    : item.isToday
                    ? 'bg-[#1D1D22] text-white hover:bg-surface-border border border-[#FEE100]/50'
                    : 'bg-[#0B0B0D] text-zinc-300 hover:text-white hover:bg-[#1D1D22] border border-[#2A2A32]'
                }`}
              >
                {/* Top line: Relative / Weekday Label */}
                <div className="flex items-center gap-1">
                  {item.isToday && !isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FEE100] inline-block" />
                  )}
                  <span
                    className={`text-[10px] tracking-wider font-semibold uppercase ${
                      isSelected
                        ? 'text-[#0B0B0D] font-black'
                        : item.isToday
                        ? 'text-[#FEE100] font-bold'
                        : 'text-[#9ca3af]'
                    }`}
                  >
                    {item.relativeLabel}
                  </span>
                </div>

                {/* Bottom line: Day Number and Month */}
                <span
                  className={`text-xs sm:text-[13px] font-sans font-bold leading-tight mt-0.5 ${
                    isSelected ? 'text-[#0B0B0D]' : 'text-slate-200'
                  }`}
                >
                  {item.dayMonthLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Scroll Chevron */}
        <button
          onClick={() => handleScroll('right')}
          aria-label="Scroll dates forward"
          className="absolute -right-1 z-10 p-1.5 rounded-full bg-[#1D1D22]/95 hover:bg-[#2A2A32] text-zinc-300 hover:text-white border border-[#3A3A45] shadow-lg backdrop-blur-sm transition-all opacity-80 group-hover:opacity-100 hidden sm:flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
