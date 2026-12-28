import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockTime, shiftClock } from '../src/lib/clock';

test('local rehearsal input supports compact numbers, hours and Danish clock notation', () => {
  for (const raw of ['1830', '18:30', '18.30']) assert.equal(clockTime(raw), '18:30');
  assert.equal(clockTime('915'), '09:15');
  assert.equal(clockTime('9'), '09:00');
  for (const raw of ['', '2400', '1260', '1:2', '1a', '12:345']) assert.equal(clockTime(raw), '');
});

test('quarter-hour adjustments preserve odd minutes and stay on the selected day', () => {
  assert.equal(shiftClock('1845', 15), '19:00');
  assert.equal(shiftClock('19:05', -15), '18:50');
  assert.equal(shiftClock('00:10', -15), '');
  assert.equal(shiftClock('23:45', 15), '');
  assert.equal(shiftClock('', 15), '');
});
