// Courses for the tests: straight lines north along the prime meridian, so each one's length is
// exactly what its profile says and its climbs are where the profile puts them.
import type { RawPoint } from '../src/course.ts';

/** Degrees of latitude in a metre, on the sphere the page measures on. */
const DEGREES_PER_METER = 180 / Math.PI / 6371000;

/** Corners of a course's elevation, as [km from the start, metres]. */
export type Profile = readonly (readonly [number, number])[];

/**
 * A point every `spacing` metres from the profile's start to its end, and at the end, each at the
 * elevation interpolated between the corners, as a GPX file writes them: [[0, 100], [1, 100],
 * [2, 150], [3, 100]] is a flat km, a 50 m climb and a 50 m descent.
 */
export function line(profile: Profile, spacing = 1000): RawPoint[] {
  const end = profile.at(-1)![0] * 1000;
  const points: RawPoint[] = [];
  for (let at = 0; at < end + spacing; at += spacing) {
    const meters = Math.min(at, end);
    points.push({
      lat: String(meters * DEGREES_PER_METER),
      lon: '0',
      ele: String(elevation(profile, meters)),
    });
  }
  return points;
}

function elevation(profile: Profile, meters: number): number {
  const next = profile.findIndex(([km]) => km * 1000 >= meters);
  if (next <= 0) {
    return profile[0][1];
  }
  const [[startKm, from], [endKm, to]] = [profile[next - 1], profile[next]];
  return from + ((to - from) * (meters - startKm * 1000)) / ((endKm - startKm) * 1000);
}

export interface GpxOptions {
  /** Track points, or route points as route planners export. */
  tag?: 'trkpt' | 'rtept';
  /** Metres between points. */
  spacing?: number;
  /** Without it, no point has an <ele>. */
  elevation?: boolean;
  /** Writes every element with this namespace prefix, as some exporters do: 'gpx' → <gpx:trkpt>. */
  prefix?: string;
}

/** A GPX file of the course along the profile. */
export function gpx(
  profile: Profile,
  { tag = 'trkpt', spacing = 1000, elevation = true, prefix }: GpxOptions = {},
): string {
  const name = (local: string) => (prefix ? `${prefix}:${local}` : local);
  const points = line(profile, spacing).map(({ lat, lon, ele }) =>
    `<${name(tag)} lat="${lat}" lon="${lon}">${
      elevation ? `<${name('ele')}>${ele}</${name('ele')}>` : ''
    }</${name(tag)}>`
  );
  const [outer, inner] = tag === 'trkpt' ? ['trk', 'trkseg'] : ['rte', undefined];
  const body = inner
    ? `<${name(inner)}>${points.join('')}</${name(inner)}>`
    : points.join('');
  const xmlns = prefix ? `xmlns:${prefix}` : 'xmlns';
  return `<?xml version="1.0" encoding="UTF-8"?>
<${name('gpx')} version="1.1" creator="test" ${xmlns}="http://www.topografix.com/GPX/1/1"><${
    name(outer)
  }>${body}</${name(outer)}></${name('gpx')}>
`;
}
