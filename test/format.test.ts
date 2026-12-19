import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  formatDistance,
  formatDuration,
  formatKm,
  keepDigits,
  parseDuration,
  parsePace,
  toDigits,
  toPairs,
} from '../src/format.ts';
import type { Meters } from '../src/pace.ts';

test('keepDigits drops everything that is not a digit', () => {
  assert.equal(keepDigits(' 4:30 ', 'time'), '430');
});

test('keepDigits keeps the first six digits of a finish time', () => {
  assert.equal(keepDigits('1234567', 'time'), '123456');
});

test('keepDigits keeps the first four digits of a pace', () => {
  assert.equal(keepDigits('12345', 'pace'), '1234');
});

test('keepDigits keeps the first five digits of a distance with no decimal separator', () => {
  assert.equal(keepDigits('123456', 'distance'), '12345');
});

test('keepDigits reads a distance with a point as km, cutting its decimals to 2: 42.195 is 42.19', () => {
  assert.equal(keepDigits('42.195', 'distance'), '4219');
});

test('keepDigits reads a distance with one decimal as km: 13.5 is 13.50', () => {
  assert.equal(keepDigits('13.5', 'distance'), '1350');
});

test('keepDigits reads a distance with a comma as km: 13,5 is 13.50', () => {
  assert.equal(keepDigits('13,5', 'distance'), '1350');
});

test('keepDigits reads a distance with 2 decimals as km: 13.04 is 13.04', () => {
  assert.equal(keepDigits('13.04', 'distance'), '1304');
});

test('keepDigits reads a point in a pace as no more than a character to drop', () => {
  assert.equal(keepDigits('4.5', 'pace'), '45');
});

test('toDigits gives a distance of 999.99 km as the digits a user would type', () => {
  assert.equal(toDigits(99999, 'distance'), '99999');
});

test('toDigits leaves a distance of 1000 km empty, as it does not fit the box', () => {
  assert.equal(toDigits(100000, 'distance'), '');
});

test('toDigits leaves a distance of 0 empty', () => {
  assert.equal(toDigits(0, 'distance'), '');
});

test('toPairs fills a finish time from the right', () => {
  assert.deepEqual(toPairs('4500', 'time'), ['00', '45', '00']);
});

test('toPairs fills a pace from the right', () => {
  assert.deepEqual(toPairs('430', 'pace'), ['04', '30']);
});

test('toPairs shows only the first digits that fit', () => {
  assert.deepEqual(toPairs('1234567', 'time'), ['12', '34', '56']);
});

test('toPairs shows all zeros for no digits', () => {
  assert.deepEqual(toPairs('', 'time'), ['00', '00', '00']);
});

test('parseDuration reads the digits as hh:mm:ss', () => {
  assert.deepEqual(parseDuration('13456'), { ok: true, value: 5696 });
});

test('parseDuration reads up to 99:59:59', () => {
  assert.deepEqual(parseDuration('995959'), { ok: true, value: 359999 });
});

test('parseDuration rejects 60 seconds or more', () => {
  assert.deepEqual(parseDuration('575'), { ok: false, error: 'out-of-range' });
});

test('parseDuration rejects 60 minutes or more', () => {
  assert.deepEqual(parseDuration('9000'), { ok: false, error: 'out-of-range' });
});

test('parseDuration reads a time of zero as empty', () => {
  assert.deepEqual(parseDuration('000'), { ok: false, error: 'empty' });
});

test('parseDuration of no digits is empty', () => {
  assert.deepEqual(parseDuration(''), { ok: false, error: 'empty' });
});

test('parsePace reads the digits as mm:ss', () => {
  assert.deepEqual(parsePace('430'), { ok: true, value: 270 });
});

test('parsePace reads up to 99:59', () => {
  assert.deepEqual(parsePace('9959'), { ok: true, value: 5999 });
});

test('parsePace rejects 60 seconds or more', () => {
  assert.deepEqual(parsePace('575'), { ok: false, error: 'out-of-range' });
});

test('parsePace reads a pace of zero as empty', () => {
  assert.deepEqual(parsePace('0000'), { ok: false, error: 'empty' });
});

test('parsePace of no digits is empty', () => {
  assert.deepEqual(parsePace(''), { ok: false, error: 'empty' });
});

test('formatDuration rounds to the second', () => {
  assert.equal(formatDuration(59.6), '1:00');
  assert.equal(formatDuration(3000), '50:00');
  assert.equal(formatDuration(5696.19), '1:34:56');
  assert.equal(formatDuration(3723), '1:02:03');
  assert.equal(formatDuration(3599.6), '1:00:00');
  assert.equal(formatDuration(26.19), '0:26');
});

test('toDigits gives a pace as the digits a user would type', () => {
  assert.equal(toDigits(300, 'pace'), '500');
});

test('toDigits gives a finish time as the digits a user would type', () => {
  assert.equal(toDigits(3000, 'time'), '5000');
});

test('toDigits gives hours as the leading digits of a finish time', () => {
  assert.equal(toDigits(5696.325, 'time'), '13456');
});

test('toDigits rounds to the nearest second, carrying into the minutes', () => {
  assert.equal(toDigits(59.6, 'pace'), '100');
});

test('toDigits gives the most a pace box holds, 99:59', () => {
  assert.equal(toDigits(5999.4, 'pace'), '9959');
});

test('toDigits gives no digits for a pace that rounds to 100:00', () => {
  assert.equal(toDigits(5999.6, 'pace'), '');
});

test('toDigits gives no digits for a time that rounds to 0', () => {
  assert.equal(toDigits(0.4, 'time'), '');
});

test('formatKm gives whole km, or the exact distance for a partial km', () => {
  assert.equal(formatKm(1000 as Meters, 'en'), '1');
  assert.equal(formatKm(21000 as Meters, 'en'), '21');
  assert.equal(formatKm(21097.5 as Meters, 'en'), '21.0975');
  assert.equal(formatKm(42195 as Meters, 'en'), '42.195');
});

test('formatKm uses the decimal separator of the locale', () => {
  assert.equal(formatKm(1000 as Meters, 'es'), '1');
  assert.equal(formatKm(21097.5 as Meters, 'es'), '21,0975');
  assert.equal(formatKm(42195 as Meters, 'es'), '42,195');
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
