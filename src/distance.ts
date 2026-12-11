import { parseDuration, type ParseError, parsePace, type Result } from './format.ts';
import type { Goal, Seconds, SecondsPerKm } from './pace.ts';
import type { Locale } from './strings.ts';

/**
 * Hundredths of a km reached in `seconds` at `secondsPerKm`, rounded down so it is always
 * reachable: 4500 s at 345 → 1304.
 */
export function distanceFor(seconds: Seconds, secondsPerKm: SecondsPerKm): number {
  // Both are whole numbers, so a quotient that isn't whole is at least 1/5999 from the next
  // one, far more than float error, and flooring it never loses 10 m.
  return Math.floor((seconds * 100) / secondsPerKm);
}

/** The result for both boxes' digits, or each box's parse error ('empty' | 'out-of-range'). */
export function solveDistance(
  digits: Record<Goal['kind'], string>,
): Result<number, Partial<Record<Goal['kind'], ParseError>>> {
  const time = parseDuration(digits.time);
  const pace = parsePace(digits.pace);
  if (time.ok && pace.ok) {
    return { ok: true, value: distanceFor(time.value, pace.value) };
  }
  return {
    ok: false,
    error: { ...(time.ok ? {} : { time: time.error }), ...(pace.ok ? {} : { pace: pace.error }) },
  };
}

/**
 * Always 2 decimals, grouped as the locale groups: 1304 → '13.04' / '13,04';
 * 35999900 → '359,999.00' / '359.999,00'. Spanish leaves 4-digit integers ungrouped.
 */
export function formatDistance(hundredths: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(hundredths / 100);
}
