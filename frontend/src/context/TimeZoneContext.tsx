import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_TIME_ZONE,
  getSavedTimeZone,
  getTimeZoneShortLabel,
  resolveIntlTimeZone,
  setSavedTimeZone,
} from '../lib/utils';

export interface TimeZoneOption {
  value: string;
  label: string;
  shortLabel: string;
}

export const AVAILABLE_TIMEZONES: TimeZoneOption[] = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (IST)', shortLabel: 'IST' },
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)', shortLabel: 'UTC' },
  { value: 'Europe/London', label: 'London (GMT/BST)', shortLabel: 'LON' },
  { value: 'America/New_York', label: 'US Eastern (ET)', shortLabel: 'EST' },
];

interface TimeZoneContextValue {
  timeZone: string;
  shortLabel: string;
  setTimeZone: (tz: string) => void;
  resetToIST: () => void;
  availableTimeZones: TimeZoneOption[];
}

const TimeZoneContext = createContext<TimeZoneContextValue | undefined>(undefined);

export const TimeZoneProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [timeZone, setTimeZoneState] = useState<string>(() => resolveIntlTimeZone(getSavedTimeZone()));

  const setTimeZone = useCallback((nextTz: string) => {
    const resolved = resolveIntlTimeZone(nextTz || DEFAULT_TIME_ZONE);
    setTimeZoneState(resolved);
    setSavedTimeZone(resolved);
  }, []);

  const resetToIST = useCallback(() => {
    setTimeZone(DEFAULT_TIME_ZONE);
  }, [setTimeZone]);

  // Keep multiple browser tabs synchronized when localStorage changes
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'tacticx_timezone' && e.newValue) {
        setTimeZoneState(resolveIntlTimeZone(e.newValue));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const shortLabel = useMemo(() => getTimeZoneShortLabel(timeZone), [timeZone]);

  const value = useMemo<TimeZoneContextValue>(
    () => ({
      timeZone,
      shortLabel,
      setTimeZone,
      resetToIST,
      availableTimeZones: AVAILABLE_TIMEZONES,
    }),
    [timeZone, shortLabel, setTimeZone, resetToIST]
  );

  return <TimeZoneContext.Provider value={value}>{children}</TimeZoneContext.Provider>;
};

export function useTimeZone(): TimeZoneContextValue {
  const ctx = useContext(TimeZoneContext);
  if (!ctx) {
    // Graceful fallback for isolated component tests rendered without TimeZoneProvider
    const fallbackTz = resolveIntlTimeZone(getSavedTimeZone());
    return {
      timeZone: fallbackTz,
      shortLabel: getTimeZoneShortLabel(fallbackTz),
      setTimeZone: (tz: string) => setSavedTimeZone(resolveIntlTimeZone(tz)),
      resetToIST: () => setSavedTimeZone(DEFAULT_TIME_ZONE),
      availableTimeZones: AVAILABLE_TIMEZONES,
    };
  }
  return ctx;
}
