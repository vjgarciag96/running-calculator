import type { Goal, Meters, Seconds, SecondsPerKm } from './pace.ts';
import type { Locale } from './strings.ts';

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export type ParseError = 'empty' | 'out-of-range';

/** What a box holds: a finish time or a pace, or a distance on the distance page. */
export type BoxKind = Goal['kind'] | 'distance';

/** How many digits a box holds: hh mm ss for a time, mm ss for a pace, ddd dd for a distance. */
export const MAX_DIGITS: Record<BoxKind, number> = { time: 6, pace: 4, distance: 5 };

/**
 * What a box's field may hold: only digits, the first ones that fit. '4:30' → '430'. A distance
 * with a '.' or ',' is km, its decimals cut or padded to 2: '42.195' → '4219', '13,5' → '1350'.
 */
export function keepDigits(text: string, kind: BoxKind): string {
  const kept = kind === 'distance'
    ? text.replace(
      /[.,]([^.,]*)$/,
      (_, decimals) => (decimals.replace(/\D/g, '') + '00').slice(0, 2),
    )
    : text;
  return kept.replace(/\D/g, '').slice(0, MAX_DIGITS[kind]);
}

/**
 * Digits filled from the right, since phone number pads have no ':', and split into the box's
 * pairs: '4500' → ['00', '45', '00'] for a finish time, '430' → ['04', '30'] for a pace.
 */
export function toPairs(digits: string, kind: Goal['kind']): string[] {
  return digits.slice(0, MAX_DIGITS[kind]).padStart(MAX_DIGITS[kind], '0').match(/../g)!;
}

/**
 * A time or pace in seconds, or a distance in hundredths of a km → the digits a user would type,
 * rounded to a whole second or hundredth, without leading zeros: 300 as a pace → '500', 3000 as a
 * time → '5000', 1304 as a distance → '1304'. '' when it rounds to 0 or doesn't fit the box (a
 * pace of 100:00 or more, a distance of 1000 km or more).
 */
export function toDigits(value: number, kind: BoxKind): string {
  const total = Math.round(value);
  const minutes = Math.floor(total / 60);
  const number = kind === 'distance'
    ? total
    : (kind === 'time' ? Math.floor(minutes / 60) * 10000 + (minutes % 60) * 100 : minutes * 100)
      + total % 60;
  const digits = String(number);
  return number > 0 && digits.length <= MAX_DIGITS[kind] ? digits : '';
}

/** Digits as hh:mm:ss → seconds (> 0): '13456' is 1:34:56. */
export function parseDuration(digits: string): Result<Seconds, ParseError> {
  const [hours, minutes, seconds] = toPairs(digits, 'time').map(Number);
  const total = hours * 3600 + minutes * 60 + seconds;
  return check<Seconds>(total, minutes < 60 && seconds < 60);
}

/** Digits as mm:ss → seconds per km (> 0): '430' is 4:30. */
export function parsePace(digits: string): Result<SecondsPerKm, ParseError> {
  const [minutes, seconds] = toPairs(digits, 'pace').map(Number);
  return check<SecondsPerKm>(minutes * 60 + seconds, seconds < 60);
}

function check<T extends number>(total: number, inRange: boolean): Result<T, ParseError> {
  // The box shows zeros, so people type them first. Until errors wait for the user to finish
  // (#20), reading those as out of range would flash an error on the way to a valid time.
  if (total === 0) {
    return { ok: false, error: 'empty' };
  }
  return inRange
    ? { ok: true, value: total as T }
    : { ok: false, error: 'out-of-range' };
}

/** Rounds to the nearest second first. < 1 h → 'm:ss', otherwise 'h:mm:ss'. */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Kilometres for a splits table, exact: 1000 → '1', 21097.5 → '21.0975' ('21,0975' in Spanish). */
export function formatKm(meters: Meters, locale: Locale): string {
  // Four decimals is 0.1 m, so every preset distance shows exactly instead of looking rounded off.
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(meters / 1000);
}

/**
 * Always 2 decimals, grouped as the locale groups: 1304 → '13.04' / '13,04';
 * 35999900 → '359,999.00' / '359.999,00'. Spanish leaves 4-digit integers ungrouped.
 */
export function formatDistance(hundredths: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(hundredths / 100);
}
