import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SESSION, solveSession } from '../src/distance.ts';

test('the default session is 3 km at 4:15, 3 km at 4:30 and 10 km at 5:45', () => {
  assert.deepEqual(DEFAULT_SESSION, [
    { distance: '300', pace: '415' },
    { distance: '300', pace: '430' },
    { distance: '1000', pace: '545' },
  ]);
});

test('solveSession times the default session at 12:45, 13:30 and 57:30', () => {
  const { segments } = solveSession(DEFAULT_SESSION);

  assert.deepEqual(segments, [
    { ok: true, value: 765 },
    { ok: true, value: 810 },
    { ok: true, value: 3450 },
  ]);
});

test('solveSession totals the default session at 16.00 km and 1:23:45', () => {
  const { total } = solveSession(DEFAULT_SESSION);

  assert.deepEqual(total, { ok: true, value: { hundredths: 1600, seconds: 5025 } });
});

test('solveSession times 0.41 km at 4:13 at 104 s, from 103.73 s', () => {
  const { segments } = solveSession([{ distance: '41', pace: '413' }]);

  assert.deepEqual(segments, [{ ok: true, value: 104 }]);
});

test('solveSession rounds only the total of two 0.41 km at 4:13: 207 s, not 208', () => {
  const { total } = solveSession([{ distance: '41', pace: '413' }, {
    distance: '41',
    pace: '413',
  }]);

  assert.deepEqual(total, { ok: true, value: { hundredths: 82, seconds: 207 } });
});

test('solveSession rounds half up: 0.50 km at 4:13 is 127 s, from 126.5 s', () => {
  const { segments } = solveSession([{ distance: '50', pace: '413' }]);

  assert.deepEqual(segments, [{ ok: true, value: 127 }]);
});

test('solveSession times 21.1 km at 5:00 at 1:45:30', () => {
  const { segments } = solveSession([{ distance: '2110', pace: '500' }]);

  assert.deepEqual(segments, [{ ok: true, value: 6330 }]);
});

test('solveSession times each of three 0.01 km at 4:13 at 3 s', () => {
  const tiny = { distance: '1', pace: '413' };

  const { segments } = solveSession([tiny, tiny, tiny]);

  assert.deepEqual(segments, [
    { ok: true, value: 3 },
    { ok: true, value: 3 },
    { ok: true, value: 3 },
  ]);
});

test('solveSession totals three 0.01 km at 4:13 at 8 s, from 7.59 s', () => {
  const tiny = { distance: '1', pace: '413' };

  const { total } = solveSession([tiny, tiny, tiny]);

  assert.deepEqual(total, { ok: true, value: { hundredths: 3, seconds: 8 } });
});

test('solveSession times 999.99 km at 99:59 at 5998940 s', () => {
  const { segments } = solveSession([{ distance: '99999', pace: '9959' }]);

  assert.deepEqual(segments, [{ ok: true, value: 5998940 }]);
});

test('solveSession totals 20 of 999.99 km at 99:59 exactly, with no float error', () => {
  const longest = Array<{ distance: string; pace: string }>(20).fill({
    distance: '99999',
    pace: '9959',
  });

  const { total } = solveSession(longest);

  assert.deepEqual(total, { ok: true, value: { hundredths: 1999980, seconds: 119978800 } });
});

test('solveSession reports a segment with an empty distance', () => {
  const { segments } = solveSession([{ distance: '', pace: '415' }]);

  assert.deepEqual(segments, [{ ok: false, error: { distance: 'empty' } }]);
});

test('solveSession still times the other segments when one has no distance', () => {
  const { segments } = solveSession([{ distance: '300', pace: '415' }, {
    distance: '',
    pace: '430',
  }]);

  assert.deepEqual(segments[0], { ok: true, value: 765 });
});

test('solveSession gives no total when a segment has no distance', () => {
  const { total } = solveSession([{ distance: '300', pace: '415' }, { distance: '', pace: '430' }]);

  assert.deepEqual(total, { ok: false, error: 'incomplete' });
});

test('solveSession reports a pace of 5:75 as out of range', () => {
  const { segments } = solveSession([{ distance: '300', pace: '575' }]);

  assert.deepEqual(segments, [{ ok: false, error: { pace: 'out-of-range' } }]);
});

test('solveSession reports an empty pace', () => {
  const { segments } = solveSession([{ distance: '300', pace: '' }]);

  assert.deepEqual(segments, [{ ok: false, error: { pace: 'empty' } }]);
});

test('solveSession gives no total when a pace is out of range', () => {
  const { total } = solveSession([{ distance: '300', pace: '415' }, {
    distance: '300',
    pace: '575',
  }]);

  assert.deepEqual(total, { ok: false, error: 'incomplete' });
});

test('solveSession reports both an empty distance and an out-of-range pace on one segment', () => {
  const { segments } = solveSession([{ distance: '000', pace: '575' }]);

  assert.deepEqual(segments, [{ ok: false, error: { distance: 'empty', pace: 'out-of-range' } }]);
});
