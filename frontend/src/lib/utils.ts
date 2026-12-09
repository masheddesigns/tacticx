import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatProbability(value?: number | null, decimals = 1): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }
  return `${(value * 100).toFixed(decimals)}%`;
}

/**
 * Converts pure mathematical probability (0..1) to commercial bookmaker decimal odds
 * like Parimatch, Bet365, etc. by incorporating the standard 5-6% bookmaker margin (overround).
 * Pure odds: 1 / P.
 * Commercial odds: 1 / (P * (1 + margin)).
 */
export function probabilityToBookmakerOdds(
  prob?: number | null,
  marginPercent = 5.0,
  decimals = 2
): number | null {
  if (prob === null || prob === undefined || isNaN(prob) || prob <= 0 || prob >= 1) {
    return null;
  }
  // Margin multiplier (e.g. 5% overround = 1.05)
  const multiplier = 1 + marginPercent / 100;
  const commercialProb = Math.min(0.98, prob * multiplier);
  const rawOdds = 1 / commercialProb;
  return Number(rawOdds.toFixed(decimals));
}

/**
 * Converts a decimal probability (0..1) to standard European Decimal Odds (e.g. 0.50 -> 2.00)
 */
export function probabilityToDecimalOdds(prob?: number | null, decimals = 2, withBookmakerMargin = true): number | null {
  if (prob === null || prob === undefined || isNaN(prob) || prob <= 0) {
    return null;
  }
  if (withBookmakerMargin) {
    return probabilityToBookmakerOdds(prob, 5.0, decimals);
  }
  return Number((1 / prob).toFixed(decimals));
}

/**
 * Formats decimal odds as European Odds string, e.g. "2.15" (matching Parimatch slip style)
 */
export function formatDecimalOdds(oddsOrProb?: number | null, isProb = false, withMargin = true): string {
  if (oddsOrProb === null || oddsOrProb === undefined || isNaN(oddsOrProb) || oddsOrProb <= 0) {
    return '—';
  }
  if (isProb) {
    const odds = probabilityToDecimalOdds(oddsOrProb, 2, withMargin);
    return odds ? odds.toFixed(2) : '—';
  }
  return oddsOrProb.toFixed(2);
}

/**
 * Returns human-friendly payout explanation for a given decimal odds and stake
 */
export function getPayoutExplanation(odds: number, stake = 10, currency = '$'): string {
  const payout = (stake * odds).toFixed(2);
  const profit = (stake * odds - stake).toFixed(2);
  return `${currency}${stake} bet returns ${currency}${payout} (${currency}${profit} profit)`;
}

export function formatLambda(value?: number | null, decimals = 2): string {
  if (value === null || value === undefined || isNaN(value)) {
    return '—';
  }
  return value.toFixed(decimals);
}

const TZ_STORAGE_KEY = 'tacticx_timezone';
export const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

/**
 * Auto-detects the browser's real IANA timezone, defaulting to IST (Asia/Kolkata) when unset or UTC.
 */
export function detectLocalTimeZone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (resolved && resolved.trim() && resolved !== 'UTC' && resolved !== 'Etc/UTC') {
      return resolved;
    }
  } catch {
    // Ignore Intl errors in restricted runtimes
  }
  return DEFAULT_TIME_ZONE;
}

export function getSavedTimeZone(): string {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(TZ_STORAGE_KEY) : null;
    if (saved && saved.trim()) {
      if (saved === 'local') return detectLocalTimeZone();
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return DEFAULT_TIME_ZONE;
}

export function setSavedTimeZone(tz: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(TZ_STORAGE_KEY, tz);
    }
  } catch {
    // Ignore storage errors
  }
}

export function resolveIntlTimeZone(timeZone?: string): string {
  const raw = (timeZone || '').trim();
  if (!raw || raw === 'local') return detectLocalTimeZone();
  if (raw.toUpperCase() === 'IST') return 'Asia/Kolkata';
  if (raw.toUpperCase() === 'UTC') return 'UTC';
  return raw;
}

export function getTimeZoneShortLabel(timeZone?: string): string {
  const tz = resolveIntlTimeZone(timeZone);
  if (tz === 'UTC') return 'UTC';
  if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'IST';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzPart) return tzPart;
  } catch {
    // Fallback below
  }
  return tz.split('/').pop()?.replace(/_/g, ' ') || tz;
}

/**
 * Parses backend ISO strings safely as UTC when no explicit offset (`Z` or `±HH:MM`) is present.
 */
export function parseUtcDate(isoString: string): Date {
  let normalized = isoString.trim().replace(' ', 'T');
  if (normalized.includes('T') && !/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(normalized)) {
    normalized += 'Z';
  }
  return new Date(normalized);
}

/**
 * Formats a UTC timestamp into date, time, and full string in the user's detected or chosen timezone.
 */
export function formatDateTime(
  isoString?: string | null,
  timeZone?: string
): { date: string; time: string; full: string } {
  if (!isoString) return { date: '—', time: '—', full: '—' };
  try {
    const d = parseUtcDate(isoString);
    if (isNaN(d.getTime())) {
      return { date: isoString, time: '', full: isoString };
    }
    const tzOption = resolveIntlTimeZone(timeZone || getSavedTimeZone());
    const date = d.toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: tzOption,
    });
    const time = d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: tzOption,
      hour12: false,
    });
    const tzLabel = getTimeZoneShortLabel(tzOption);
    return { date, time: `${time} ${tzLabel}`, full: `${date} ${time} ${tzLabel}` };
  } catch {
    return { date: isoString, time: '', full: isoString };
  }
}

/**
 * Formats a UTC timestamp into a compact kickoff clock string (e.g. "19:30 IST").
 */
export function formatKickoffClock(isoString?: string | null, timeZone?: string): string {
  if (!isoString) return 'TBD';
  try {
    const d = parseUtcDate(isoString);
    if (isNaN(d.getTime())) return 'TBD';
    const tzOption = resolveIntlTimeZone(timeZone || getSavedTimeZone());
    const hhmm = d.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tzOption,
    });
    return `${hhmm} ${getTimeZoneShortLabel(tzOption)}`;
  } catch {
    return 'TBD';
  }
}

/**
 * Returns formatted YYYY-MM-DD date string for today in detected or specified timezone.
 */
export function getTodayString(timeZone?: string): string {
  const d = new Date();
  const tzOption = resolveIntlTimeZone(timeZone || getSavedTimeZone());
  return d.toLocaleDateString('en-CA', { timeZone: tzOption });
}

/**
 * Returns formatted YYYY-MM-DD string offset by days (+1 tomorrow, -1 yesterday) in target timezone.
 */
export function getDayOffsetString(offsetDays: number, timeZone?: string): string {
  const tzOption = resolveIntlTimeZone(timeZone || getSavedTimeZone());
  const now = new Date();
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: tzOption });
  const [y, m, day] = todayStr.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1, day + offsetDays, 12, 0, 0));
  return target.toLocaleDateString('en-CA', { timeZone: 'UTC' });
}

/**
 * Formats a YYYY-MM-DD string into a short label like "3 Dec".
 */
export function formatDayDisplay(dateStr: string, _timeZone?: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(Date.UTC(year, month, day, 12, 0, 0));
      return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

/**
 * Returns human-friendly date header ("Today", "Tomorrow", "Yesterday", or formatted weekday) in user's timezone.
 */
export function getRelativeDateLabel(isoString?: string | null, timeZone?: string): string {
  if (!isoString) return 'Unscheduled';
  try {
    const matchDate = parseUtcDate(isoString);
    if (isNaN(matchDate.getTime())) return isoString;

    const refDate = new Date();
    const tzOption = resolveIntlTimeZone(timeZone || getSavedTimeZone());

    const matchDayStr = matchDate.toLocaleDateString('en-CA', { timeZone: tzOption });
    const todayStr = refDate.toLocaleDateString('en-CA', { timeZone: tzOption });

    const refParts = todayStr.split('-').map(Number);
    const matchParts = matchDayStr.split('-').map(Number);
    const refUtc = Date.UTC(refParts[0], refParts[1] - 1, refParts[2]);
    const matchUtc = Date.UTC(matchParts[0], matchParts[1] - 1, matchParts[2]);
    const diffDays = Math.round((matchUtc - refUtc) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Tomorrow';
    if (diffDays === -1) return 'Yesterday';

    return matchDate.toLocaleDateString('en-GB', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      timeZone: tzOption,
    });
  } catch {
    return 'Upcoming';
  }
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (navigator?.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}
