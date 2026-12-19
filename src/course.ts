// A race course from its GPX file, and goal paces for each km that account for its climbs and
// descents. The page reads the file; everything here works on what it found.
import type { Result } from './format.ts';
import type { Meters, Seconds, SecondsPerKm, Split } from './pace.ts';

/** Files over 10 MiB aren't read. */
export const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Why a file gives no course: the page's checks on the file, then what is in it. Each has its
 * message in the page, whose id is the error.
 */
export const COURSE_ERRORS = ['tooLarge', 'unreadable', 'noRoute', 'noElevation'] as const;
export type CourseError = (typeof COURSE_ERRORS)[number];

/** A trkpt or rtept as found in the file: its attributes and <ele> text, or null. */
export interface RawPoint {
  lat: string | null;
  lon: string | null;
  ele: string | null;
}

interface GpxPoint {
  lat: number;
  lon: number;
  ele?: number;
}

/** The elevation `at` metres from the start, both in metres. */
export interface Sample {
  at: number;
  ele: number;
}

export interface Course {
  meters: Meters;
  /** Every 100 m from the start, and at the end. */
  samples: readonly Sample[];
  ascent: number;
  descent: number;
}

export interface CourseSplit extends Split {
  secondsPerKm: SecondsPerKm;
  /** The elevation at the split's end less that at its start, in metres. */
  climb: number;
}

const EARTH_RADIUS = 6371000;
const SAMPLE_METERS = 100;
const METERS_PER_MILE = 1609.344;
// 99:59:59, the most the time box holds.
const LONGEST_TIME = 99 * 3600 + 59 * 60 + 59;

/** The course along the points found in a GPX file. */
export function readCourse(
  found: { trkpt: readonly RawPoint[]; rtept: readonly RawPoint[] },
): Result<Course, 'noRoute' | 'noElevation'> {
  const points = readPoints(found);
  return points.ok ? measure(points.value) : points;
}

/**
 * The track points, from every track and segment in order, when any is usable, else the route
 * points. A point with a missing, non-numeric or out-of-range coordinate is skipped, and an empty
 * or non-numeric elevation is missing.
 */
function readPoints(
  found: { trkpt: readonly RawPoint[]; rtept: readonly RawPoint[] },
): Result<GpxPoint[], 'noRoute'> {
  const track = found.trkpt.flatMap(usable);
  const points = track.length > 0 ? track : found.rtept.flatMap(usable);
  return points.length < 2 ? { ok: false, error: 'noRoute' } : { ok: true, value: points };
}

function usable(point: RawPoint): GpxPoint[] {
  const lat = number(point.lat);
  const lon = number(point.lon);
  const ele = number(point.ele);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) {
    return [];
  }
  return [Number.isFinite(ele) ? { lat, lon, ele } : { lat, lon }];
}

// Number() reads '', blanks and null as 0, which would put a point on the equator.
function number(text: string | null): number {
  return text?.trim() ? Number(text) : NaN;
}

/**
 * The course's length along its points, and its elevation sampled every 100 m, interpolated by
 * distance between the points that have one and held flat beyond the first and last of them.
 * Sampling at a fixed spacing counts a gentle climb however densely it was recorded.
 */
function measure(points: readonly GpxPoint[]): Result<Course, 'noRoute' | 'noElevation'> {
  let meters = 0;
  const known: Sample[] = [];
  points.forEach((point, i) => {
    meters += i > 0 ? distance(points[i - 1], point) : 0;
    if (point.ele !== undefined) {
      known.push({ at: meters, ele: point.ele });
    }
  });
  if (meters === 0) {
    return { ok: false, error: 'noRoute' };
  }
  if (known.length === 0) {
    return { ok: false, error: 'noElevation' };
  }

  const samples: Sample[] = [];
  let j = 0;
  for (let at = 0;; at = Math.min(at + SAMPLE_METERS, meters)) {
    while (j < known.length - 1 && known[j + 1].at < at) {
      j++;
    }
    samples.push({ at, ele: elevationAt(known[j], known[j + 1], at) });
    if (at === meters) {
      break;
    }
  }

  let ascent = 0;
  let descent = 0;
  for (let i = 1; i < samples.length; i++) {
    const change = samples[i].ele - samples[i - 1].ele;
    ascent += Math.max(change, 0);
    descent -= Math.min(change, 0);
  }
  return { ok: true, value: { meters: meters as Meters, samples, ascent, descent } };
}

// `a` is the last known elevation before `at`, or the first one, and `b` the one after it, if any.
function elevationAt(a: Sample, b: Sample | undefined, at: number): number {
  if (at <= a.at || !b) {
    return a.ele;
  }
  return a.ele + ((b.ele - a.ele) * (at - a.at)) / (b.at - a.at);
}

// Haversine, on a sphere.
function distance(a: GpxPoint, b: GpxPoint): number {
  const radians = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * radians) / 2) ** 2
    + Math.cos(a.lat * radians) * Math.cos(b.lat * radians)
      * Math.sin(((b.lon - a.lon) * radians) / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(h));
}

/**
 * The course at 5:00/km, rounded to the minute: 3000 m → 900 s. At least a minute, and at most
 * what the time box holds, 99:59:59, so the box is never left empty.
 */
export function startingSeconds(meters: Meters): Seconds {
  const seconds = Math.max(1, Math.round(meters / 200)) * 60;
  return Math.min(seconds, LONGEST_TIME) as Seconds;
}

/**
 * Each km's time, and a last partial one's, so the course takes exactly `goal`. Between samples
 * the flat pace p, in s/mile, becomes p + 15 × grade% uphill and p + 8 × grade% downhill, and
 * never under 1 s/mile. Each stretch's share of the goal is its length times that pace. A
 * remainder under 5 m joins the last km.
 */
export function plan(course: Course, goal: Seconds): CourseSplit[] {
  const { meters, samples } = course;
  const flat = (goal / meters) * METERS_PER_MILE;
  const weights = samples.slice(1).map((b, i) => {
    const a = samples[i];
    const grade = (100 * (b.ele - a.ele)) / (b.at - a.at);
    return (b.at - a.at) * Math.max(1, flat + (grade > 0 ? 15 : 8) * grade);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  const ends: number[] = [];
  for (let end = 1000; end <= meters - 5; end += 1000) {
    ends.push(end);
  }
  ends.push(meters);

  const splits: CourseSplit[] = [];
  let weightSoFar = 0;
  let splitStart = samples[0];
  for (let i = 0; i < weights.length; i++) {
    weightSoFar += weights[i];
    const sample = samples[i + 1];
    if (sample.at < ends[splits.length]) {
      continue;
    }
    // A share of the goal, not a sum of seconds, so the last one is the goal exactly.
    const cumulativeSeconds = (goal * weightSoFar) / total;
    const seconds = cumulativeSeconds - (splits.at(-1)?.cumulativeSeconds ?? 0);
    const length = sample.at - splitStart.at;
    splits.push({
      meters: length as Meters,
      seconds: seconds as Seconds,
      cumulativeMeters: sample.at as Meters,
      cumulativeSeconds: cumulativeSeconds as Seconds,
      secondsPerKm: ((seconds * 1000) / length) as SecondsPerKm,
      climb: sample.ele - splitStart.ele,
    });
    splitStart = sample;
  }
  return splits;
}

/** A climb in whole metres: '+50', '−50' with a minus sign, or '0'. */
export function formatClimb(meters: number): string {
  const rounded = Math.round(meters);
  return rounded > 0 ? `+${rounded}` : rounded < 0 ? `−${-rounded}` : '0';
}
