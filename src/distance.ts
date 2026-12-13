import {
  type BoxKind,
  parseDuration,
  type ParseError,
  parsePace,
  type Result,
  toDigits,
} from './format.ts';
import type { Seconds, SecondsPerKm } from './pace.ts';
import type { Locale } from './strings.ts';

/** The page's boxes, in order. */
export const KINDS: BoxKind[] = ['time', 'pace', 'distance'];

/**
 * Everything the page holds. One box is pinned and stays an input; of the other two, one is an
 * input and one is Calculated from the two inputs.
 */
export interface DistanceInputs {
  pinned: BoxKind;
  /** Never the pinned box. */
  calculated: BoxKind;
  /** What was typed in each box. The Calculated box's digits are ignored. */
  digits: Record<BoxKind, string>;
}

/** Pace pinned: 1:00:00 at 5:00 gives 12.00 km. */
export const INITIAL: DistanceInputs = {
  pinned: 'pace',
  calculated: 'distance',
  digits: { time: '10000', pace: '500', distance: '' },
};

export interface DistanceSolved {
  /** What each box shows: the inputs' digits as typed, the Calculated one's worked out. */
  digits: Record<BoxKind, string>;
  /** The inputs that are out of range. */
  invalid: BoxKind[];
  /** Why the Calculated box is empty, when the user can do something about it. */
  message?: 'out-of-range' | 'doesntFit';
}

/** Digits as ddd.dd → hundredths of a km (> 0): '1304' is 13.04 km. Every 5 digits are in range. */
export function parseDistance(digits: string): Result<number, 'empty'> {
  const hundredths = Number(digits);
  return hundredths > 0 ? { ok: true, value: hundredths } : { ok: false, error: 'empty' };
}

/** Every box's digits, with the Calculated one worked out from the two inputs. */
export function solve({ calculated, digits }: DistanceInputs): DistanceSolved {
  const parsed: Record<BoxKind, Result<number, ParseError>> = {
    time: parseDuration(digits.time),
    pace: parsePace(digits.pace),
    distance: parseDistance(digits.distance),
  };
  const shown = { ...digits, [calculated]: '' };
  const inputKinds = KINDS.filter((kind) => kind !== calculated);
  const invalid = inputKinds.filter((kind) => {
    const input = parsed[kind];
    return !input.ok && input.error === 'out-of-range';
  });
  if (invalid.length > 0) {
    return { digits: shown, invalid, message: 'out-of-range' };
  }
  const values = {} as Record<BoxKind, number>;
  for (const kind of inputKinds) {
    const input = parsed[kind];
    if (!input.ok) {
      return { digits: shown, invalid };
    }
    values[kind] = input.value;
  }
  shown[calculated] = workOut(calculated, values);
  return shown[calculated]
    ? { digits: shown, invalid }
    : { digits: shown, invalid, message: 'doesntFit' };
}

// The Calculated box's digits from the other two, in seconds, seconds per km and hundredths of a km:
// '' when the value rounds to 0 or doesn't fit the box.
function workOut(
  kind: BoxKind,
  { time, pace, distance }: Record<BoxKind, number>,
): string {
  switch (kind) {
    case 'time':
      return toDigits((distance * pace) / 100, 'time');
    case 'pace':
      return toDigits((time * 100) / distance, 'pace');
    case 'distance':
      return toDigits(distanceFor(time as Seconds, pace as SecondsPerKm), 'distance');
  }
}

/**
 * Digits typed in an input replace its digits. Digits in the Calculated box make it an input, and
 * the other unpinned box Calculated, only when they differ from what it shows, leading zeros aside,
 * so focusing it or a rejected key changes nothing.
 */
export function edit(inputs: DistanceInputs, kind: BoxKind, digits: string): DistanceInputs {
  const typed = { ...inputs, digits: { ...inputs.digits, [kind]: digits } };
  if (kind !== inputs.calculated) {
    return typed;
  }
  const same = digits.replace(/^0+/, '') === solve(inputs).digits[kind];
  return same ? inputs : { ...typed, calculated: unpinnedInput(inputs) };
}

/**
 * Moves the pin to `kind`. Pinning the Calculated box makes it an input holding the value it
 * showed, and the box pinned before Calculated. The pinned box stays pinned.
 */
export function pin(inputs: DistanceInputs, kind: BoxKind): DistanceInputs {
  if (kind !== inputs.calculated) {
    return { ...inputs, pinned: kind };
  }
  return {
    pinned: kind,
    calculated: inputs.pinned,
    digits: { ...inputs.digits, [kind]: solve(inputs).digits[kind] },
  };
}

// The input that isn't pinned.
function unpinnedInput({ pinned, calculated }: DistanceInputs): BoxKind {
  return KINDS.find((kind) => kind !== pinned && kind !== calculated)!;
}

/**
 * Hundredths of a km reached in `seconds` at `secondsPerKm`, rounded down so it is always
 * reachable: 4500 s at 345 → 1304.
 */
export function distanceFor(seconds: Seconds, secondsPerKm: SecondsPerKm): number {
  // Both are whole numbers, so a quotient that isn't whole is at least 1/5999 from the next
  // one, far more than float error, and flooring it never loses 10 m.
  return Math.floor((seconds * 100) / secondsPerKm);
}

/**
 * Always 2 decimals, grouped as the locale groups: 1304 → '13.04' / '13,04';
 * 35999900 → '359,999.00' / '359.999,00'. Spanish leaves 4-digit integers ungrouped.
 */
export function formatDistance(hundredths: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(hundredths / 100);
}

/** What a screen reader hears for a distance box's digits: '13.04 km' / '13,04 km', or ''. */
export function distanceSpoken(digits: string, locale: Locale, km: string): string {
  const hundredths = parseDistance(digits);
  return hundredths.ok ? `${formatDistance(hundredths.value, locale)} ${km}` : '';
}

// A session: segments of a distance at a pace, timed one by one and in total.

/** Enough for a detailed session, and it keeps the page small. */
export const MAX_SEGMENTS = 20;

/** A segment as typed: its distance box's digits, ddd.dd, and its pace box's, mm:ss. */
export interface SegmentInput {
  distance: string;
  pace: string;
}

export const DEFAULT_SESSION: readonly SegmentInput[] = [
  { distance: '300', pace: '415' },
  { distance: '300', pace: '430' },
  { distance: '1000', pace: '545' },
];

export type SegmentResult = Result<Seconds, { distance?: 'empty'; pace?: ParseError }>;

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
    const distance = parseDistance(segment.distance);
    const pace = parsePace(segment.pace);
    if (distance.ok && pace.ok) {
      hundredths += distance.value;
      centiseconds += distance.value * pace.value;
      return { ok: true, value: toSeconds(distance.value * pace.value) };
    }
    complete = false;
    return {
      ok: false,
      error: {
        ...(distance.ok ? {} : { distance: distance.error }),
        ...(pace.ok ? {} : { pace: pace.error }),
      },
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
