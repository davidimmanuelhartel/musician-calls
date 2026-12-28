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
