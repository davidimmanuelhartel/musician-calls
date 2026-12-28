import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ensembleSchema, ensembleDefaults, type Ensemble } from '../src/lib/ensembles';

test('a rehearsal period is optional and requires a complete ordered pair', () => {
  const base = { id: crypto.randomUUID(), name: 'Test', organizer_name: 'Owner', venue: 'Hall' };
  assert.ok(ensembleSchema.safeParse(base).success);
  for (const [rehearsal_start, rehearsal_end, success] of [
    ['18:00', '21:00', true],
    ['', '21:00', false],
    ['18:00', '', false],
    ['18:00', '18:00', false],
    ['21:00', '18:00', false],
    ['12:00', '25:30', false],
  ] as const) {
    assert.equal(
      ensembleSchema.safeParse({ ...base, rehearsal_start, rehearsal_end }).success,
      success,
    );
  }
  const defaults = ensembleDefaults({
    ...base,
    rehearsal_start: '18:30:00',
    rehearsal_end: '21:00:00',
  } as unknown as Ensemble);
  assert.equal(defaults.call_time, '18:30');
  assert.equal(defaults.end_time, '21:00');
});

import { upcomingRehearsals, regularLabel } from '../src/lib/rehearsals';
const schedule = { rehearsal_days: [1, 4], rehearsal_start: '18:30:00', rehearsal_end: '21:00:00' };
test('next three rehearsals include today only before the start in Copenhagen', () => {
  assert.deepEqual(upcomingRehearsals(schedule, Date.parse('2026-03-26T17:29Z')).dates, [
    '2026-03-26',
    '2026-03-30',
    '2026-04-02',
  ]);
  assert.deepEqual(upcomingRehearsals(schedule, Date.parse('2026-03-26T17:30Z')).dates, [
    '2026-03-30',
    '2026-04-02',
    '2026-04-06',
  ]);
  assert.equal(
    upcomingRehearsals(schedule, Date.parse('2026-03-30T16:30Z')).dates[0],
    '2026-04-02',
  );
  assert.equal(regularLabel(schedule, 'en'), 'Mon, Thu · 18:30–21:00');
});
test('irregular dates and invalid days are never assumed', () => {
  assert.deepEqual(upcomingRehearsals({ ...schedule, rehearsal_days: [] }).dates, []);
  const base = { id: crypto.randomUUID(), name: 'Ensemble', organizer_name: 'Sam', venue: 'Hall' };
  assert.equal(ensembleSchema.safeParse({ ...base, rehearsal_days: [4] }).success, false);
  assert.equal(
    ensembleSchema.safeParse({
      ...base,
      rehearsal_start: '18:30',
      rehearsal_end: '21:00',
      rehearsal_days: [8],
    }).success,
    false,
  );
});
test('skip missing and ambiguous local hours across Sunday clock changes', () => {
  const sunday = { ...schedule, rehearsal_days: [7], rehearsal_start: '02:30' };
  assert.equal(upcomingRehearsals(sunday, Date.parse('2026-03-28T10:00Z')).dates[0], '2026-04-05');
  assert.equal(upcomingRehearsals(sunday, Date.parse('2026-10-24T10:00Z')).dates[0], '2026-11-01');
});
