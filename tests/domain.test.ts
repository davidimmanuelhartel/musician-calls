import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  callStatus,
  eventTimes,
  responseSchema,
  safeNext,
  feeLabel,
  callSchema,
} from '../src/lib/domain';
import { en, da } from '../src/lib/i18n';
test('expired is derived, filled remains filled after the event', () => {
  const past = new Date(0).toISOString();
  assert.equal(callStatus({ status: 'open', event_at: past }), 'expired');
  assert.equal(callStatus({ status: 'filled', event_at: past }), 'filled');
});
test('Copenhagen times use summer and winter offsets', () => {
  assert.equal(
    eventTimes({ date: '2030-07-01', call_time: '16:30', performance_time: '19:30' }, 0).call_at,
    '2030-07-01T14:30:00Z',
  );
  assert.equal(
    eventTimes({ date: '2030-01-01', call_time: '16:30', performance_time: '' }, 0).call_at,
    '2030-01-01T15:30:00Z',
  );
});
test('rejects nonexistent and ambiguous clock times and backwards performances', () => {
  assert.throws(() =>
    eventTimes({ date: '2026-03-29', call_time: '02:30', performance_time: '' }, 0),
  );
  assert.throws(() =>
    eventTimes({ date: '2026-10-25', call_time: '02:30', performance_time: '' }, 0),
  );
  assert.throws(() =>
    eventTimes({ date: '2030-01-01', call_time: '19:30', performance_time: '16:30' }, 0),
  );
});
test('uses performance as expiration, otherwise call time', () => {
  assert.doesNotThrow(() =>
    eventTimes(
      { date: '2030-01-01', call_time: '16:30', performance_time: '19:30' },
      Date.parse('2030-01-01T16:00:00Z'),
    ),
  );
  assert.throws(() =>
    eventTimes(
      { date: '2030-01-01', call_time: '16:30', performance_time: '' },
      Date.parse('2030-01-01T16:00:00Z'),
    ),
  );
});
test('auth return paths cannot redirect externally or outside the active language', () => {
  assert.equal(safeNext('//evil.example', 'en'), '/en/ensembles');
  assert.equal(safeNext('/da/calls/new', 'en'), '/en/ensembles');
  assert.equal(safeNext('/en/calls/new', 'en'), '/en/ensembles');
  const id = crypto.randomUUID();
  assert.equal(safeNext(`/en/calls/new?ensemble=${id}`, 'en'), `/en/calls/new?ensemble=${id}`);
  assert.equal(safeNext(`/en/ensembles/${id}`, 'en'), `/en/ensembles/${id}`);
  assert.equal(safeNext(`/da/join/${'a'.repeat(64)}`, 'da'), `/da/join/${'a'.repeat(64)}`);
  assert.equal(safeNext(`/en/calls/new?ensemble=${id}&next=//evil.example`, 'en'), '/en/ensembles');
  assert.equal(safeNext('/en/calls/new?next=https://evil.example', 'en'), '/en/ensembles');
});
test('invitation replies accept only the answer and optional previous answer', () => {
  const call_id = crypto.randomUUID();
  for (const availability of ['available', 'unavailable', 'maybe']) {
    const reply = { call_id, availability };
    assert.deepEqual(responseSchema.parse(reply), reply);
    responseSchema.parse({ ...reply, previous: 'maybe' });
    for (const invalid of [
      { name: 'Other' },
      { email: 'fake@example.com' },
      { phone: '12345' },
      { website: 'bot' },
      { previous: 'invalid' },
      { availability: 'invalid' },
      { call_id: 'invalid' },
    ]) {
      assert.equal(responseSchema.safeParse({ ...reply, ...invalid }).success, false);
    }
  }
});
test('every English message has Danish copy, with localized compensation', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(da).sort());
  assert.equal(
    feeLabel({ compensation_type: 'negotiable', compensation_amount: null, currency: null }, 'da'),
    'Efter aftale',
  );
});

test('publishing always requires an ensemble ID', () => {
  const input = {
    id: crypto.randomUUID(),
    instrument: 'trombone',
    date: '2030-01-01',
    call_time: '16:30',
    venue: 'Venue',
    compensation_type: 'unpaid',
    currency: 'DKK',
  };
  assert.equal(callSchema.safeParse(input).success, false);
  assert.equal(callSchema.safeParse({ ...input, ensemble_id: crypto.randomUUID() }).success, true);
});

test('rehearsal hours use Copenhagen time and keep the original expiry', () => {
  const values = {
    date: '2030-07-01',
    call_time: '18:30',
    end_time: '21:00',
    performance_time: '',
  };
  const times = eventTimes(values, 0);
  assert.equal(times.end_at, '2030-07-01T19:00:00Z');
  assert.equal(times.performance_at, null);
  assert.throws(() => eventTimes(values, Date.parse('2030-07-01T17:00:00Z')));
  for (const end_time of ['18:30', '16:00'])
    assert.throws(() => eventTimes({ ...values, end_time }, 0));
  assert.throws(() => eventTimes({ ...values, performance_time: '21:30' }, 0));
});
