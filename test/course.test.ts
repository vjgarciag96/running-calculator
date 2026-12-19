import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Course,
  formatClimb,
  measure,
  plan,
  type RawPoint,
  readPoints,
  startingSeconds,
} from '../src/course.ts';
import type { Meters, Seconds } from '../src/pace.ts';
import { line } from './gpx.ts';

/** A raw point as the page reads it from the file, with `ele` missing unless given. */
function raw(lat: string | null, lon: string | null, ele: string | null = null): RawPoint {
  return { lat, lon, ele };
}

/** The course along `points`, which must measure. */
function course(points: Parameters<typeof measure>[0]): Course {
  const measured = measure(points);
  assert.ok(measured.ok, `course does not measure: ${JSON.stringify(measured)}`);
  return measured.value;
}

/** A course straight from its samples, for planning. Each km's end must be a sample. */
function sampled(meters: number, samples: [number, number][]): Course {
  return {
    meters: meters as Meters,
    samples: samples.map(([at, ele]) => ({ at, ele })),
    ascent: 0,
    descent: 0,
    low: 0,
    high: 0,
  };
}

// Scenario 1's course: a flat km at 100 m, a km climbing to 150 m, a km back down to 100 m.
const HILL = [[0, 100], [1, 100], [2, 150], [3, 100]] as const;
// The same course sampled only at each km.
const HILL_SAMPLED = sampled(3000, [[0, 100], [1000, 100], [2000, 150], [3000, 100]]);

test('readPoints reads track points in order, with their elevation', () => {
  const read = readPoints({
    trkpt: [raw('1.5', '2', '10'), raw('1.6', '2.1', '12.5')],
    rtept: [],
  });

  assert.deepEqual(read, {
    ok: true,
    value: [{ lat: 1.5, lon: 2, ele: 10 }, { lat: 1.6, lon: 2.1, ele: 12.5 }],
  });
});

test('readPoints reads route points when the file has no track points', () => {
  const read = readPoints({ trkpt: [], rtept: [raw('1', '2'), raw('3', '4')] });

  assert.deepEqual(read, { ok: true, value: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }] });
});

test('readPoints reads route points when no track point is usable', () => {
  const read = readPoints({ trkpt: [raw(null, '2')], rtept: [raw('1', '2'), raw('3', '4')] });

  assert.deepEqual(read, { ok: true, value: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }] });
});

test('readPoints prefers track points when the file has both', () => {
  const read = readPoints({ trkpt: [raw('1', '2'), raw('3', '4')], rtept: [raw('5', '6')] });

  assert.deepEqual(read, { ok: true, value: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }] });
});

test('readPoints skips points with a missing, empty or non-numeric coordinate', () => {
  const read = readPoints({
    trkpt: [
      raw(null, '2'),
      raw('1', null),
      raw('', '2'),
      raw('1', 'east'),
      raw('1', '2'),
      raw('3', '4'),
    ],
    rtept: [],
  });

  assert.deepEqual(read, { ok: true, value: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }] });
});

test('readPoints skips points outside the range of latitudes and longitudes', () => {
  const read = readPoints({
    trkpt: [raw('90.1', '0'), raw('-90.1', '0'), raw('0', '180.1'), raw('0', '-180.1')],
    rtept: [],
  });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('readPoints keeps points on the edges of the ranges', () => {
  const read = readPoints({ trkpt: [raw('90', '180'), raw('-90', '-180')], rtept: [] });

  assert.deepEqual(read, { ok: true, value: [{ lat: 90, lon: 180 }, { lat: -90, lon: -180 }] });
});

test('readPoints treats an empty or non-numeric elevation as missing', () => {
  const read = readPoints({
    trkpt: [raw('1', '2', ''), raw('3', '4', 'high'), raw('5', '6', ' 7 ')],
    rtept: [],
  });

  assert.deepEqual(read, {
    ok: true,
    value: [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }, { lat: 5, lon: 6, ele: 7 }],
  });
});

test('readPoints finds no route in a single usable point', () => {
  const read = readPoints({ trkpt: [raw('1', '2'), raw(null, null)], rtept: [] });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('readPoints finds no route in a file with no points', () => {
  const read = readPoints({ trkpt: [], rtept: [] });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('measure gives the great-circle length: 0.01° of latitude is 1111.95 m', () => {
  const measured = course([{ lat: 0, lon: 0, ele: 0 }, { lat: 0.01, lon: 0, ele: 0 }]);

  assert.equal(measured.meters.toFixed(2), '1111.95');
});

test('measure adds up the length between every pair of points', () => {
  const measured = course([
    { lat: 0, lon: 0, ele: 0 },
    { lat: 0, lon: 0.01, ele: 0 },
    { lat: 0.01, lon: 0.01, ele: 0 },
  ]);

  assert.equal(measured.meters.toFixed(2), '2223.90');
});

test('measure finds no route in points that never move', () => {
  const measured = measure([{ lat: 1, lon: 2, ele: 3 }, { lat: 1, lon: 2, ele: 3 }]);

  assert.deepEqual(measured, { ok: false, error: 'noRoute' });
});

test('measure finds no elevation when no point has one', () => {
  const measured = measure([{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }]);

  assert.deepEqual(measured, { ok: false, error: 'noElevation' });
});

test('measure samples the elevation every 100 m from the start, and at the end', () => {
  const measured = course(line([[0, 100], [0.25, 125]]));

  assert.deepEqual(
    measured.samples.map(({ at, ele }) => [Math.round(at), Math.round(ele)]),
    [[0, 100], [100, 110], [200, 120], [250, 125]],
  );
});

test('measure interpolates the elevation of points that have none', () => {
  const [start, , end] = line([[0, 100], [0.2, 120]], 100);

  const measured = course([start, { lat: (start.lat + end.lat) / 2, lon: 0 }, end]);

  assert.deepEqual(measured.samples.map(({ ele }) => Math.round(ele)), [100, 110, 120]);
});

test('measure holds the elevation flat before the first point and after the last that have one', () => {
  const [a, b, c, d] = line([[0, 0], [0.3, 300]], 100);

  const measured = course([{ ...a, ele: undefined }, b, c, { ...d, ele: undefined }]);

  assert.deepEqual(measured.samples.map(({ ele }) => Math.round(ele)), [100, 100, 200, 200]);
});

test('measure adds up the ascent and descent between samples', () => {
  const measured = course(line(HILL));

  assert.deepEqual(
    [measured.ascent, measured.descent].map(Math.round),
    [50, 50],
  );
});

test('measure finds the lowest and highest sampled elevation', () => {
  const measured = course(line([[0, 100], [1, 80], [2, 150], [3, 120]]));

  assert.deepEqual([measured.low, measured.high].map(Math.round), [80, 150]);
});

test('measure counts a climb that rises 0.6 m between points 20 m apart', () => {
  const measured = course(line([[0, 0], [1, 30]], 20));

  assert.equal(Math.round(measured.ascent), 30);
});

test('startingSeconds gives 3 km at 5:00/km: 15:00', () => {
  assert.equal(startingSeconds(3000 as Meters), 900);
});

test('startingSeconds rounds to the minute: a marathon at 5:00/km starts at 3:31:00', () => {
  assert.equal(startingSeconds(42195 as Meters), 12660);
});

test('startingSeconds gives at least a minute, so the time box is never empty', () => {
  assert.equal(startingSeconds(10 as Meters), 60);
});

test('plan slows the climb and speeds the descent: 4:53, 5:38, 4:29 for 15:00 over the hill', () => {
  const splits = plan(HILL_SAMPLED, 900 as Seconds);

  assert.deepEqual(splits.map((split) => Math.round(split.secondsPerKm)), [293, 338, 269]);
});

test('plan gives the hill cumulative times of 4:53, 10:31 and 15:00', () => {
  const splits = plan(HILL_SAMPLED, 900 as Seconds);

  assert.deepEqual(splits.map((split) => Math.round(split.cumulativeSeconds)), [293, 631, 900]);
});

test('plan ends the hill on exactly the goal time', () => {
  const splits = plan(HILL_SAMPLED, 900 as Seconds);

  assert.equal(splits.at(-1)!.cumulativeSeconds, 900);
});

test('plan gives each km of the hill its net elevation change', () => {
  const splits = plan(HILL_SAMPLED, 900 as Seconds);

  assert.deepEqual(splits.map((split) => split.climb), [0, 50, -50]);
});

test('plan gives the same splits for the hill measured from a point every metre', () => {
  const sparse = plan(course(line(HILL)), 900 as Seconds);

  const dense = plan(course(line(HILL, 1)), 900 as Seconds);

  assert.deepEqual(
    dense.map((split) => [Math.round(split.secondsPerKm), Math.round(split.climb)]),
    sparse.map((split) => [Math.round(split.secondsPerKm), Math.round(split.climb)]),
  );
});

test('plan ends a flat 2.5 km in 12:30 on a partial km of 500 m at 5:00/km', () => {
  const splits = plan(sampled(2500, [[0, 0], [1000, 0], [2000, 0], [2500, 0]]), 750 as Seconds);

  assert.deepEqual(splits.at(-1), {
    meters: 500,
    seconds: 150,
    cumulativeMeters: 2500,
    cumulativeSeconds: 750,
    secondsPerKm: 300,
    climb: 0,
  });
});

test('plan gives a flat 2.5 km three rows', () => {
  const splits = plan(sampled(2500, [[0, 0], [1000, 0], [2000, 0], [2500, 0]]), 750 as Seconds);

  assert.equal(splits.length, 3);
});

test('plan joins a remainder under 5 m to the last km', () => {
  const splits = plan(
    sampled(3004.9, [[0, 0], [1000, 0], [2000, 0], [3000, 0], [3004.9, 0]]),
    900 as Seconds,
  );

  assert.deepEqual(splits.map((split) => split.cumulativeMeters), [1000, 2000, 3004.9]);
});

test('plan gives a remainder of 5 m a row of its own', () => {
  const splits = plan(
    sampled(3005, [[0, 0], [1000, 0], [2000, 0], [3000, 0], [3005, 0]]),
    900 as Seconds,
  );

  assert.deepEqual(splits.map((split) => split.cumulativeMeters), [1000, 2000, 3000, 3005]);
});

test('plan never runs a steep descent faster than 1 s per mile', () => {
  // At 1000 s over 2 km the flat pace is 804.672 s/mile, and the 200% descent would take 1600 off.
  const splits = plan(sampled(2000, [[0, 2000], [1000, 0], [2000, 0]]), 1000 as Seconds);

  assert.equal(splits[0].seconds.toFixed(3), '1.241');
});

test('plan on a flat course gives every km the same time', () => {
  const splits = plan(sampled(2000, [[0, 10], [1000, 10], [2000, 10]]), 600 as Seconds);

  assert.deepEqual(splits.map((split) => split.seconds), [300, 300]);
});

test('formatClimb signs a climb with a plus', () => {
  assert.equal(formatClimb(50), '+50');
});

test('formatClimb signs a descent with a minus sign', () => {
  assert.equal(formatClimb(-50), '−50');
});

test('formatClimb rounds to the metre, and shows less than half a metre as 0', () => {
  assert.deepEqual([formatClimb(12.6), formatClimb(-0.4), formatClimb(0.4)], ['+13', '0', '0']);
});
