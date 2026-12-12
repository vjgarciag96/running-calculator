import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  distanceFor,
  type DistanceInputs,
  edit,
  formatDistance,
  INITIAL,
  parseDistance,
  pin,
  solve,
  solveDistance,
} from '../src/distance.ts';
import type { BoxKind } from '../src/format.ts';
import type { Seconds, SecondsPerKm } from '../src/pace.ts';

/** The page's state with `pinned` and `calculated`, and the digits typed in each box. */
function state(
  pinned: BoxKind,
  calculated: BoxKind,
  digits: Partial<Record<BoxKind, string>>,
): DistanceInputs {
  return { pinned, calculated, digits: { time: '', pace: '', distance: '', ...digits } };
}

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

test('the page opens with pace pinned, 1:00:00 and 5:00 typed, and distance Calculated', () => {
  assert.deepEqual(INITIAL, state('pace', 'distance', { time: '10000', pace: '500' }));
});

test('solve works out 12.00 km for 1:00:00 at 5:00', () => {
  const solved = solve(INITIAL);

  assert.deepEqual(solved, {
    digits: { time: '10000', pace: '500', distance: '1200' },
    invalid: [],
  });
});

test('solve works out 1:14:59 for 13.04 km at 5:45, rounding 4498.8 s', () => {
  const solved = solve(state('pace', 'time', { pace: '545', distance: '1304' }));

  assert.deepEqual(solved.digits, { time: '11459', pace: '545', distance: '1304' });
});

test('solve works out 4:12 for 10.00 km in 42:00', () => {
  const solved = solve(state('time', 'pace', { time: '4200', distance: '1000' }));

  assert.deepEqual(solved.digits, { time: '4200', pace: '412', distance: '1000' });
});

test('solve works out the distance from the typed time and pace, ignoring its own digits', () => {
  const solved = solve(state('pace', 'distance', { time: '11500', pace: '545', distance: '999' }));

  assert.equal(solved.digits.distance, '1304');
});

test('solve rounds a Calculated distance down to 10 m: 10:00 at 7:00 is 1.42 km', () => {
  const solved = solve(state('pace', 'distance', { time: '1000', pace: '700' }));

  assert.equal(solved.digits.distance, '142');
});

test('solve rounds a Calculated pace to the nearest second: 10:00 for 1.42 km is 7:03', () => {
  const solved = solve(state('distance', 'pace', { time: '1000', distance: '142' }));

  assert.equal(solved.digits.pace, '703');
});

test('solve rounds a Calculated pace of exactly half a second up: 10:01 for 2 km is 5:01', () => {
  const solved = solve(state('distance', 'pace', { time: '1001', distance: '200' }));

  assert.equal(solved.digits.pace, '501');
});

test('solve rounds a Calculated time of exactly half a second up: 0.50 km at 5:01 is 2:31', () => {
  const solved = solve(state('pace', 'time', { pace: '501', distance: '50' }));

  assert.equal(solved.digits.time, '231');
});

test('solve leaves a pace from 0.01 km in 1:00:00 empty, as too large to fit', () => {
  const solved = solve(state('time', 'pace', { time: '10000', distance: '1' }));

  assert.deepEqual(solved, {
    digits: { time: '10000', pace: '', distance: '1' },
    invalid: [],
    message: 'doesntFit',
  });
});

test('solve leaves a time from 999.99 km at 99:59 empty, as too large to fit', () => {
  const solved = solve(state('pace', 'time', { pace: '9959', distance: '99999' }));

  assert.deepEqual(solved, {
    digits: { time: '', pace: '9959', distance: '99999' },
    invalid: [],
    message: 'doesntFit',
  });
});

test('solve leaves a distance from 99:59:59 at 0:01 empty, as too large to fit', () => {
  const solved = solve(state('pace', 'distance', { time: '995959', pace: '1' }));

  assert.deepEqual(solved, {
    digits: { time: '995959', pace: '1', distance: '' },
    invalid: [],
    message: 'doesntFit',
  });
});

test('solve works out 999.99 km, the largest distance that fits, for 99:59:57 at 6:00', () => {
  const solved = solve(state('pace', 'distance', { time: '995957', pace: '600' }));

  assert.equal(solved.digits.distance, '99999');
});

test('solve leaves a pace from 999.99 km in 0:00:01 empty, as it rounds to 0', () => {
  const solved = solve(state('distance', 'pace', { time: '1', distance: '99999' }));

  assert.deepEqual(solved, {
    digits: { time: '1', pace: '', distance: '99999' },
    invalid: [],
    message: 'doesntFit',
  });
});

test('solve leaves a distance from 0:01 at 99:59 empty, as it rounds to 0', () => {
  const solved = solve(state('pace', 'distance', { time: '1', pace: '9959' }));

  assert.equal(solved.message, 'doesntFit');
});

test('solve leaves a time that rounds to 0 empty: 0.01 km at 0:01', () => {
  const solved = solve(state('pace', 'time', { pace: '1', distance: '1' }));

  assert.equal(solved.message, 'doesntFit');
});

test('solve leaves the Calculated box empty with no message when an input is empty', () => {
  const solved = solve(state('pace', 'time', { pace: '500', distance: '' }));

  assert.deepEqual(solved, {
    digits: { time: '', pace: '500', distance: '' },
    invalid: [],
  });
});

test('solve leaves the Calculated box empty with no message when an input is zero', () => {
  const solved = solve(state('distance', 'pace', { time: '000', distance: '1000' }));

  assert.deepEqual(solved, {
    digits: { time: '000', pace: '', distance: '1000' },
    invalid: [],
  });
});

test('solve reports a time input out of range and leaves the Calculated box empty', () => {
  const solved = solve(state('pace', 'distance', { time: '17500', pace: '500' }));

  assert.deepEqual(solved, {
    digits: { time: '17500', pace: '500', distance: '' },
    invalid: ['time'],
    message: 'out-of-range',
  });
});

test('solve reports a pace input out of range', () => {
  const solved = solve(state('time', 'distance', { time: '10000', pace: '575' }));

  assert.deepEqual(solved.invalid, ['pace']);
});

test('solve reports an input out of range even when the other input is empty', () => {
  const solved = solve(state('pace', 'distance', { time: '17500', pace: '' }));

  assert.deepEqual(solved, {
    digits: { time: '17500', pace: '', distance: '' },
    invalid: ['time'],
    message: 'out-of-range',
  });
});

test('solve reports both inputs when both are out of range', () => {
  const solved = solve(state('pace', 'distance', { time: '17500', pace: '575' }));

  assert.deepEqual(solved.invalid, ['time', 'pace']);
});

test('solve never reports the Calculated box out of range, whatever digits it held', () => {
  const solved = solve(state('pace', 'time', { time: '17500', pace: '500', distance: '1000' }));

  assert.deepEqual(solved, {
    digits: { time: '5000', pace: '500', distance: '1000' },
    invalid: [],
  });
});

test('edit in the pinned box replaces its digits and changes no roles', () => {
  const edited = edit(INITIAL, 'pace', '545');

  assert.deepEqual(edited, state('pace', 'distance', { time: '10000', pace: '545' }));
});

test('edit in the other input replaces its digits and changes no roles', () => {
  const edited = edit(INITIAL, 'time', '11500');

  assert.deepEqual(edited, state('pace', 'distance', { time: '11500', pace: '500' }));
});

test('edit in the Calculated box with new digits makes it an input and the other input Calculated', () => {
  const edited = edit(INITIAL, 'distance', '1304');

  assert.deepEqual(edited, state('pace', 'time', { time: '10000', pace: '500', distance: '1304' }));
});

test('edit in a Calculated time with pace pinned makes distance Calculated again', () => {
  const timeCalculated = state('pace', 'time', { time: '10000', pace: '545', distance: '1304' });

  const edited = edit(timeCalculated, 'time', '11500');

  assert.deepEqual(
    edited,
    state('pace', 'distance', { time: '11500', pace: '545', distance: '1304' }),
  );
});

test('edit in the Calculated box with the digits it shows changes nothing', () => {
  const edited = edit(INITIAL, 'distance', '1200');

  assert.equal(edited, INITIAL);
});

test('edit in the Calculated box with the digits it shows plus leading zeros changes nothing', () => {
  const edited = edit(INITIAL, 'distance', '01200');

  assert.equal(edited, INITIAL);
});

test('edit emptying the Calculated box makes it an input with no digits', () => {
  const edited = edit(INITIAL, 'distance', '');

  assert.deepEqual(edited, state('pace', 'time', { time: '10000', pace: '500', distance: '' }));
});

test('edit in an empty Calculated box with no digits changes nothing', () => {
  const empty = state('pace', 'distance', { time: '', pace: '500' });

  const edited = edit(empty, 'distance', '');

  assert.equal(edited, empty);
});

test('pin on the pinned box changes nothing', () => {
  const pinned = pin(INITIAL, 'pace');

  assert.deepEqual(pinned, INITIAL);
});

test('pin on the other input moves the pin there and keeps the Calculated box', () => {
  const pinned = pin(INITIAL, 'time');

  assert.deepEqual(pinned, state('time', 'distance', { time: '10000', pace: '500' }));
});

test('pin on the Calculated box makes it an input with the value it showed, and the box pinned before Calculated', () => {
  const pinned = pin(INITIAL, 'distance');

  assert.deepEqual(
    pinned,
    state('distance', 'pace', { time: '10000', pace: '500', distance: '1200' }),
  );
});

test('pin on the Calculated box carries over a value left empty as not fitting', () => {
  const pinned = pin(state('pace', 'distance', { time: '995959', pace: '1' }), 'distance');

  assert.deepEqual(pinned, state('distance', 'pace', { time: '995959', pace: '1' }));
});

// Every role state (pinned, Calculated) and every action on it, to show none lets the pinned box
// become the Calculated one.
for (
  const [pinned, calculated] of [
    ['time', 'pace'],
    ['time', 'distance'],
    ['pace', 'time'],
    ['pace', 'distance'],
    ['distance', 'time'],
    ['distance', 'pace'],
  ] as const
) {
  const before = state(pinned, calculated, { time: '10000', pace: '500', distance: '1200' });
  for (
    const [action, after] of [
      ['pin time', pin(before, 'time')],
      ['pin pace', pin(before, 'pace')],
      ['pin distance', pin(before, 'distance')],
      ['type in time', edit(before, 'time', '1')],
      ['type in pace', edit(before, 'pace', '1')],
      ['type in distance', edit(before, 'distance', '1')],
    ] as const
  ) {
    test(`${action} with ${pinned} pinned and ${calculated} Calculated keeps the pinned box an input`, () => {
      assert.notEqual(after.pinned, after.calculated);
    });
  }
}

test('parseDistance reads digits as hundredths of a km: 1304 is 13.04 km', () => {
  assert.deepEqual(parseDistance('1304'), { ok: true, value: 1304 });
});

test('parseDistance reads 999.99 km, the most a box holds', () => {
  assert.deepEqual(parseDistance('99999'), { ok: true, value: 99999 });
});

test('parseDistance reads leading zeros as nothing: 00050 is 0.50 km', () => {
  assert.deepEqual(parseDistance('00050'), { ok: true, value: 50 });
});

test('parseDistance reports no digits as empty', () => {
  assert.deepEqual(parseDistance(''), { ok: false, error: 'empty' });
});

test('parseDistance reports zero as empty', () => {
  assert.deepEqual(parseDistance('000'), { ok: false, error: 'empty' });
});
