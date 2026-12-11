import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceFor, formatDistance, solveDistance } from '../src/distance.ts';
import type { Seconds, SecondsPerKm } from '../src/pace.ts';

test('distanceFor gives 13.04 km for 1:15:00 at 5:45', () => {
  assert.equal(distanceFor(4500 as Seconds, 345 as SecondsPerKm), 1304);
});

test('distanceFor gives 5 km for 30:00 at 6:00', () => {
  assert.equal(distanceFor(1800 as Seconds, 360 as SecondsPerKm), 500);
});

test('distanceFor gives 9.96 km for 42:00 at 4:13', () => {
  assert.equal(distanceFor(2520 as Seconds, 253 as SecondsPerKm), 996);
});

test('distanceFor rounds down even when the next 10 m is nearly reached: 10:00 at 7:00 is 1.42 km', () => {
  assert.equal(distanceFor(600 as Seconds, 420 as SecondsPerKm), 142);
});

test('distanceFor gives the exact distance when the time is a whole number of 10 m', () => {
  assert.equal(distanceFor(4200 as Seconds, 420 as SecondsPerKm), 1000);
});

test('distanceFor gives 4.60 km for 0:23 at 0:05, with no float error from dividing first', () => {
  assert.equal(distanceFor(23 as Seconds, 5 as SecondsPerKm), 460);
});

test('distanceFor gives 8.20 km for 0:41 at 0:05, with no float error from dividing first', () => {
  assert.equal(distanceFor(41 as Seconds, 5 as SecondsPerKm), 820);
});

test('distanceFor gives 359,999 km for the longest time at the fastest pace', () => {
  assert.equal(distanceFor(359999 as Seconds, 1 as SecondsPerKm), 35999900);
});

test('solveDistance gives the distance for both boxes', () => {
  assert.deepEqual(solveDistance({ time: '11500', pace: '545' }), { ok: true, value: 1304 });
});

test('solveDistance reports an empty time box', () => {
  assert.deepEqual(solveDistance({ time: '', pace: '500' }), {
    ok: false,
    error: { time: 'empty' },
  });
});

test('solveDistance reports a pace of zero as empty', () => {
  assert.deepEqual(solveDistance({ time: '10000', pace: '000' }), {
    ok: false,
    error: { pace: 'empty' },
  });
});

test('solveDistance reports a time over range', () => {
  assert.deepEqual(solveDistance({ time: '17500', pace: '500' }), {
    ok: false,
    error: { time: 'out-of-range' },
  });
});

test('solveDistance reports a pace over range', () => {
  assert.deepEqual(solveDistance({ time: '10000', pace: '575' }), {
    ok: false,
    error: { pace: 'out-of-range' },
  });
});

test('solveDistance reports both boxes when both are wrong', () => {
  assert.deepEqual(solveDistance({ time: '17500', pace: '' }), {
    ok: false,
    error: { time: 'out-of-range', pace: 'empty' },
  });
});

test('formatDistance always shows two decimals in English', () => {
  assert.equal(formatDistance(1304, 'en'), '13.04');
  assert.equal(formatDistance(500, 'en'), '5.00');
});

test('formatDistance uses a decimal comma in Spanish', () => {
  assert.equal(formatDistance(1304, 'es'), '13,04');
});

test('formatDistance groups thousands in English', () => {
  assert.equal(formatDistance(123456, 'en'), '1,234.56');
  assert.equal(formatDistance(35999900, 'en'), '359,999.00');
});

test('formatDistance leaves four-digit kilometres ungrouped in Spanish', () => {
  assert.equal(formatDistance(123456, 'es'), '1234,56');
});

test('formatDistance groups six-digit kilometres in Spanish', () => {
  assert.equal(formatDistance(35999900, 'es'), '359.999,00');
});
