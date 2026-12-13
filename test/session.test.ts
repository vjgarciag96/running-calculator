import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanKm, DEFAULT_SESSION, parseKm, solveSession } from '../src/session.ts';

test('cleanKm shows a comma typed on the English page as a point', () => {
  assert.equal(cleanKm('3,5', 'en'), '3.5');
});

test('cleanKm shows a point typed on the Spanish page as a comma', () => {
  assert.equal(cleanKm('3.5', 'es'), '3,5');
});

test('cleanKm keeps the separator the locale uses', () => {
  assert.equal(cleanKm('3,5', 'es'), '3,5');
});

test('cleanKm keeps 3 integer digits and 2 decimals: 999.99', () => {
  assert.equal(cleanKm('999.99', 'en'), '999.99');
});

test('cleanKm refuses a 3rd decimal: 3.456', () => {
  assert.equal(cleanKm('3.456', 'en'), undefined);
});

test('cleanKm refuses a 4th integer digit: 1234', () => {
  assert.equal(cleanKm('1234', 'en'), undefined);
});

test('cleanKm refuses a 4th integer digit typed in the middle: 9 after the 1 of 123,45', () => {
  assert.equal(cleanKm('1923,45', 'es'), undefined);
});

test('cleanKm refuses 12,45 with its comma deleted: 1245', () => {
  assert.equal(cleanKm('1245', 'es'), undefined);
});

test('cleanKm refuses a pasted 1234.5', () => {
  assert.equal(cleanKm('1234.5', 'es'), undefined);
});

test('cleanKm refuses a pasted 1,234.5 with a thousands separator', () => {
  assert.equal(cleanKm('1,234.5', 'es'), undefined);
});

test('cleanKm refuses a pasted 1e3', () => {
  assert.equal(cleanKm('1e3', 'en'), undefined);
});

test('cleanKm refuses a letter', () => {
  assert.equal(cleanKm('2a', 'en'), undefined);
});

test('cleanKm refuses a second separator', () => {
  assert.equal(cleanKm('21.1.', 'en'), undefined);
});

test('cleanKm refuses a second separator of the other kind', () => {
  assert.equal(cleanKm('2,1.5', 'es'), undefined);
});

test('cleanKm keeps a leading separator: ,5', () => {
  assert.equal(cleanKm(',5', 'es'), ',5');
});

test('cleanKm keeps a lone separator', () => {
  assert.equal(cleanKm('.', 'en'), '.');
});

test('cleanKm gives 21.1 for 21,1 pasted on the English page', () => {
  assert.equal(cleanKm('21,1', 'en'), '21.1');
});

test('cleanKm gives 21,1 for 21.1 pasted on the Spanish page', () => {
  assert.equal(cleanKm('21.1', 'es'), '21,1');
});

test('cleanKm does not pad to 2 decimals', () => {
  assert.equal(cleanKm('3.', 'en'), '3.');
});

test('cleanKm leaves an empty field empty', () => {
  assert.equal(cleanKm('', 'en'), '');
});

test('parseKm reads 21,1 as 2110 hundredths', () => {
  assert.deepEqual(parseKm('21,1'), { ok: true, value: 2110 });
});

test('parseKm reads 21.1 as 2110 hundredths', () => {
  assert.deepEqual(parseKm('21.1'), { ok: true, value: 2110 });
});

test('parseKm reads .5 as 50 hundredths', () => {
  assert.deepEqual(parseKm('.5'), { ok: true, value: 50 });
});

test('parseKm reads 0,05 as 5 hundredths', () => {
  assert.deepEqual(parseKm('0,05'), { ok: true, value: 5 });
});

test('parseKm reads 3 as 300 hundredths', () => {
  assert.deepEqual(parseKm('3'), { ok: true, value: 300 });
});

test('parseKm reads 999.99 as 99999 hundredths', () => {
  assert.deepEqual(parseKm('999.99'), { ok: true, value: 99999 });
});

test('parseKm reads an empty field as empty', () => {
  assert.deepEqual(parseKm(''), { ok: false, error: 'empty' });
});

test('parseKm reads 0 as empty', () => {
  assert.deepEqual(parseKm('0'), { ok: false, error: 'empty' });
});

test('parseKm reads 0,00 as empty', () => {
  assert.deepEqual(parseKm('0,00'), { ok: false, error: 'empty' });
});

test('parseKm reads a lone separator as empty', () => {
  assert.deepEqual(parseKm(','), { ok: false, error: 'empty' });
});

test('the default session is 3 km at 4:15, 3 km at 4:30 and 10 km at 5:45', () => {
  assert.deepEqual(DEFAULT_SESSION, [
    { km: '3', pace: '415' },
    { km: '3', pace: '430' },
    { km: '10', pace: '545' },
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
  const { segments } = solveSession([{ km: '0.41', pace: '413' }]);

  assert.deepEqual(segments, [{ ok: true, value: 104 }]);
});

test('solveSession rounds only the total of two 0.41 km at 4:13: 207 s, not 208', () => {
  const { total } = solveSession([{ km: '0.41', pace: '413' }, { km: '0,41', pace: '413' }]);

  assert.deepEqual(total, { ok: true, value: { hundredths: 82, seconds: 207 } });
});

test('solveSession rounds half up: 0.50 km at 4:13 is 127 s, from 126.5 s', () => {
  const { segments } = solveSession([{ km: '0.50', pace: '413' }]);

  assert.deepEqual(segments, [{ ok: true, value: 127 }]);
});

test('solveSession times 21.1 km at 5:00 at 1:45:30', () => {
  const { segments } = solveSession([{ km: '21,1', pace: '500' }]);

  assert.deepEqual(segments, [{ ok: true, value: 6330 }]);
});

test('solveSession times each of three 0.01 km at 4:13 at 3 s', () => {
  const tiny = { km: '0.01', pace: '413' };

  const { segments } = solveSession([tiny, tiny, tiny]);

  assert.deepEqual(segments, [
    { ok: true, value: 3 },
    { ok: true, value: 3 },
    { ok: true, value: 3 },
  ]);
});

test('solveSession totals three 0.01 km at 4:13 at 8 s, from 7.59 s', () => {
  const tiny = { km: '0.01', pace: '413' };

  const { total } = solveSession([tiny, tiny, tiny]);

  assert.deepEqual(total, { ok: true, value: { hundredths: 3, seconds: 8 } });
});

test('solveSession times 999.99 km at 99:59 at 5998940 s', () => {
  const { segments } = solveSession([{ km: '999.99', pace: '9959' }]);

  assert.deepEqual(segments, [{ ok: true, value: 5998940 }]);
});

test('solveSession totals 20 of 999.99 km at 99:59 exactly, with no float error', () => {
  const longest = Array<{ km: string; pace: string }>(20).fill({ km: '999.99', pace: '9959' });

  const { total } = solveSession(longest);

  assert.deepEqual(total, { ok: true, value: { hundredths: 1999980, seconds: 119978800 } });
});

test('solveSession reports a segment with an empty distance', () => {
  const { segments } = solveSession([{ km: '', pace: '415' }]);

  assert.deepEqual(segments, [{ ok: false, error: { km: 'empty' } }]);
});

test('solveSession still times the other segments when one has no distance', () => {
  const { segments } = solveSession([{ km: '3', pace: '415' }, { km: '', pace: '430' }]);

  assert.deepEqual(segments[0], { ok: true, value: 765 });
});

test('solveSession gives no total when a segment has no distance', () => {
  const { total } = solveSession([{ km: '3', pace: '415' }, { km: '', pace: '430' }]);

  assert.deepEqual(total, { ok: false, error: 'incomplete' });
});

test('solveSession reports a pace of 5:75 as out of range', () => {
  const { segments } = solveSession([{ km: '3', pace: '575' }]);

  assert.deepEqual(segments, [{ ok: false, error: { pace: 'out-of-range' } }]);
});

test('solveSession reports an empty pace', () => {
  const { segments } = solveSession([{ km: '3', pace: '' }]);

  assert.deepEqual(segments, [{ ok: false, error: { pace: 'empty' } }]);
});

test('solveSession gives no total when a pace is out of range', () => {
  const { total } = solveSession([{ km: '3', pace: '415' }, { km: '3', pace: '575' }]);

  assert.deepEqual(total, { ok: false, error: 'incomplete' });
});

test('solveSession reports both an empty distance and an out-of-range pace on one segment', () => {
  const { segments } = solveSession([{ km: '0', pace: '575' }]);

  assert.deepEqual(segments, [{ ok: false, error: { km: 'empty', pace: 'out-of-range' } }]);
});
