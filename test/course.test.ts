import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Course,
  formatClimb,
  plan,
  type RawPoint,
  readCourse,
  startingSeconds,
} from '../src/course.ts';
import type { Meters, Seconds } from '../src/pace.ts';
import { line } from './gpx.ts';

/** A point as the page finds it in the file, with `ele` missing unless given. */
function raw(lat: string | null, lon: string | null, ele: string | null = null): RawPoint {
  return { lat, lon, ele };
}

/** The course along track points `trkpt`, which must give one. */
function course(trkpt: RawPoint[]): Course {
  const read = readCourse({ trkpt, rtept: [] });
  assert.ok(read.ok, `no course: ${JSON.stringify(read)}`);
  return read.value;
}

/** A course straight from its samples, for planning. Each km's end must be a sample. */
function sampled(meters: number, samples: [number, number][]): Course {
  return {
    meters: meters as Meters,
    samples: samples.map(([at, ele]) => ({ at, ele })),
    ascent: 0,
    descent: 0,
  };
}

// Scenario 1's course: a flat km at 100 m, a km climbing to 150 m, a km back down to 100 m.
const HILL = [[0, 100], [1, 100], [2, 150], [3, 100]] as const;
// The same course sampled only at each km.
const HILL_SAMPLED = sampled(3000, [[0, 100], [1000, 100], [2000, 150], [3000, 100]]);

test('readCourse measures along the track points, in order', () => {
  const read = course([raw('1', '0', '10'), raw('1.01', '0', '10'), raw('1', '0', '10')]);

  assert.equal(read.meters.toFixed(2), '2223.90');
});

test('readCourse measures the great-circle length: 0.01° of longitude on the equator is 1111.95 m', () => {
  const read = course([raw('0', '0', '0'), raw('0', '0.01', '0')]);

  assert.equal(read.meters.toFixed(2), '1111.95');
});

test('readCourse reads route points when the file has no track points', () => {
  const read = readCourse({ trkpt: [], rtept: [raw('1', '0', '5'), raw('1.01', '0', '5')] });

  assert.equal(read.ok && read.value.meters.toFixed(2), '1111.95');
});

test('readCourse reads route points when no track point is usable', () => {
  const read = readCourse({
    trkpt: [raw(null, '0', '5'), raw('1', null, '5')],
    rtept: [raw('1', '0', '5'), raw('1.01', '0', '5')],
  });

  assert.equal(read.ok && read.value.meters.toFixed(2), '1111.95');
});

test('readCourse prefers track points when the file has both', () => {
  const read = readCourse({
    trkpt: [raw('1', '0', '5'), raw('1.01', '0', '5')],
    rtept: [raw('1', '0', '5'), raw('1.02', '0', '5')],
  });

  assert.equal(read.ok && read.value.meters.toFixed(2), '1111.95');
});

test('readCourse skips points with a missing, empty, blank or non-numeric coordinate', () => {
  // Read as 0, any of them would add a leg to the equator or the prime meridian.
  const read = course([
    raw('1', '1', '5'),
    raw(null, '1', '5'),
    raw('1', null, '5'),
    raw('', '1', '5'),
    raw('1', '  ', '5'),
    raw('1', 'east', '5'),
    raw('1.01', '1', '5'),
  ]);

  assert.equal(read.meters.toFixed(2), '1111.95');
});

test('readCourse finds no route in points outside the range of latitudes and longitudes', () => {
  const read = readCourse({
    trkpt: [raw('90.1', '0', '5'), raw('-90.1', '0', '5'), raw('0', '180.1', '5')],
    rtept: [],
  });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('readCourse keeps points on the edges of the ranges: pole to pole is 20015.09 km', () => {
  const read = course([raw('90', '180', '0'), raw('-90', '-180', '0')]);

  assert.equal((read.meters / 1000).toFixed(2), '20015.09');
});

test('readCourse treats an empty, blank or non-numeric elevation as missing', () => {
  // Read as 0, any of them would sample 0 m at the start.
  const read = course([
    raw('0', '0', ''),
    raw('0.0005', '0', '  '),
    raw('0.001', '0', 'high'),
    raw('0.002', '0', ' 7 '),
  ]);

  assert.deepEqual(read.samples.map(({ ele }) => ele), [7, 7, 7, 7]);
});

test('readCourse finds no route in a single usable point', () => {
  const read = readCourse({ trkpt: [raw('1', '2', '5'), raw(null, null, '5')], rtept: [] });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('readCourse finds no route in a file with no points', () => {
  const read = readCourse({ trkpt: [], rtept: [] });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('readCourse finds no route in points that never move', () => {
  const read = readCourse({ trkpt: [raw('1', '2', '3'), raw('1', '2', '3')], rtept: [] });

  assert.deepEqual(read, { ok: false, error: 'noRoute' });
});

test('readCourse finds no elevation when no point has one', () => {
  const read = readCourse({ trkpt: [raw('0', '0'), raw('0.01', '0')], rtept: [] });

  assert.deepEqual(read, { ok: false, error: 'noElevation' });
});

test('readCourse samples the elevation every 100 m from the start, and at the end', () => {
  const read = course(line([[0, 100], [0.25, 125]]));

  assert.deepEqual(
    read.samples.map(({ at, ele }) => [Math.round(at), Math.round(ele)]),
    [[0, 100], [100, 110], [200, 120], [250, 125]],
  );
});

test('readCourse interpolates the elevation of points that have none', () => {
  const [start, , end] = line([[0, 100], [0.2, 120]], 100);

  const read = course([start, { ...start, lat: String(Number(end.lat) / 2), ele: null }, end]);

  assert.deepEqual(read.samples.map(({ ele }) => Math.round(ele)), [100, 110, 120]);
});

test('readCourse holds the elevation flat before the first point and after the last that have one', () => {
  const [a, b, c, d] = line([[0, 0], [0.3, 300]], 100);

  const read = course([{ ...a, ele: null }, b, c, { ...d, ele: null }]);

  assert.deepEqual(read.samples.map(({ ele }) => Math.round(ele)), [100, 100, 200, 200]);
});

test('readCourse adds up 50 m of ascent and 30 m of descent on a course that ends higher', () => {
  const read = course(line([[0, 100], [1, 150], [2, 120]]));

  assert.deepEqual([read.ascent, read.descent].map(Math.round), [50, 30]);
});

test('readCourse counts a climb that rises 0.6 m between points 20 m apart', () => {
  const read = course(line([[0, 0], [1, 30]], 20));

  assert.equal(Math.round(read.ascent), 30);
});

test('readCourse measures a course of 17,800 km, longer than a browser can spread its samples', () => {
  const read = course([raw('-80', '0', '0'), raw('80', '0', '0')]);

  assert.equal(Math.round(read.meters / 1000), 17791);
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

test('startingSeconds gives 99:59:00 for 1199.8 km, which fits the time box', () => {
  assert.equal(startingSeconds(1199800 as Meters), 359940);
});

test('startingSeconds holds 1200 km at the most the time box holds, 99:59:59', () => {
  assert.equal(startingSeconds(1200000 as Meters), 359999);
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

test('plan gives the hill measured from a point every metre the same paces and climbs', () => {
  const dense = course(line(HILL, 1));

  const splits = plan(dense, 900 as Seconds);

  assert.deepEqual(
    splits.map((split) => [Math.round(split.secondsPerKm), Math.round(split.climb)]),
    [[293, 0], [338, 50], [269, -50]],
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
