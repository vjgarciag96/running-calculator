// A session: segments of a distance at a pace, timed one by one and in total.
import { type ParseError, parsePace, type Result } from './format.ts';
import type { Seconds } from './pace.ts';
import type { Locale } from './strings.ts';

/** Enough for a detailed session, and it keeps the page small. */
export const MAX_SEGMENTS = 20;

/** A segment as typed: the km field's text after cleanKm, and the pace box's digits. */
export interface SegmentInput {
  km: string;
  pace: string;
}

export const DEFAULT_SESSION: readonly SegmentInput[] = [
  { km: '3', pace: '415' },
  { km: '3', pace: '430' },
  { km: '10', pace: '545' },
];

/**
 * What the km field may hold, in the locale's separator: digits and the first '.' or ',', at most
 * 3 integer digits and 2 decimals, the first ones that fit. Everything else is dropped. Never pads.
 * '3.456' → '3.45', '1234' → '123', 'a2b1.1.' → '21.1'; '21.1' → '21,1' in Spanish.
 */
export function cleanKm(text: string, locale: Locale): string {
  let whole = '';
  let separator = '';
  let decimals = '';
  for (const char of text) {
    if (/\d/.test(char)) {
      if (!separator && whole.length < 3) {
        whole += char;
      } else if (separator && decimals.length < 2) {
        decimals += char;
      }
    } else if (/[.,]/.test(char)) {
      separator = locale === 'es' ? ',' : '.';
    }
  }
  return whole + separator + decimals;
}

/** Cleaned text → hundredths of a km (> 0): '21,1' → 2110, '.5' → 50; '', '0', ',' → empty. */
export function parseKm(text: string): Result<number, 'empty'> {
  const [whole, decimals = ''] = text.split(/[.,]/);
  const hundredths = Number(whole) * 100 + Number(decimals.padEnd(2, '0'));
  return hundredths > 0 ? { ok: true, value: hundredths } : { ok: false, error: 'empty' };
}

export type SegmentResult = Result<Seconds, { km?: 'empty'; pace?: ParseError }>;

export interface SessionResult {
  segments: SegmentResult[];
  /** Only when every segment has a time. */
  total: Result<{ hundredths: number; seconds: Seconds }, 'incomplete'>;
}

/**
 * Each segment's time and the session's, rounded half up to the second only at the end: two of
 * 0.41 km at 4:13 take 104 s each, and 207 s together.
 */
export function solveSession(segments: readonly SegmentInput[]): SessionResult {
  // Hundredths of a km times seconds per km is centiseconds, a whole number, so the sum is exact.
  let hundredths = 0;
  let centiseconds = 0;
  let complete = true;
  const results = segments.map((segment): SegmentResult => {
    const km = parseKm(segment.km);
    const pace = parsePace(segment.pace);
    if (km.ok && pace.ok) {
      hundredths += km.value;
      centiseconds += km.value * pace.value;
      return { ok: true, value: toSeconds(km.value * pace.value) };
    }
    complete = false;
    return {
      ok: false,
      error: { ...(km.ok ? {} : { km: km.error }), ...(pace.ok ? {} : { pace: pace.error }) },
    };
  });
  return {
    segments: results,
    total: complete
      ? { ok: true, value: { hundredths, seconds: toSeconds(centiseconds) } }
      : { ok: false, error: 'incomplete' },
  };
}

/** To the nearest second, half up. */
function toSeconds(centiseconds: number): Seconds {
  return Math.floor((centiseconds + 50) / 100) as Seconds;
}
