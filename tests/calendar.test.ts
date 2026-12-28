import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarEvent } from '../src/lib/calendar';
const event = {
  id: crypto.randomUUID(),
  ensemble_name: 'Øresund',
  instrument: 'trombone',
  position: '3',
  venue: 'Hall, A',
  address: 'A; B\r\nBEGIN:VEVENT',
  call_at: '2027-03-29T18:30:00+02:00',
  end_at: '2027-03-29T21:00:00+02:00',
  published_at: '2027-03-10T10:00:00Z',
  filled_at: null,
  token: 'private-token',
};
test('one private calendar event, with stable UID, correct UTC times and no personal link', () => {
  const draft = calendarEvent(event, 'da', false);
  const final = calendarEvent({ ...event, filled_at: '2027-03-11T12:00Z' }, 'en', true);
  for (const body of [draft, final]) {
    assert.ok(body.includes('UID:' + event.id + '@tutti.davidhartel.com'));
    assert.ok(body.includes('DTSTART:20270329T163000Z\r\nDTEND:20270329T190000Z'));
    assert.ok(body.includes('LOCATION:Hall\\, A\\, A\\; B\\nBEGIN:VEVENT'));
    assert.equal(body.split('\r\nBEGIN:VEVENT').length, 2);
    assert.doesNotMatch(body, /private-token|invite=|RRULE/);
  }
  assert.match(draft, /Øresund · Basun 3/);
  assert.match(draft, /STATUS:TENTATIVE/);
  assert.match(final, /STATUS:CONFIRMED/);
  assert.match(final, /Trombone 3/);
});
test('folds UTF-8 by octets without inventing a missing end time', () => {
  const name = 'Å🎺'.repeat(50);
  const file = calendarEvent({ ...event, ensemble_name: name, end_at: null }, 'da', false);
  assert.doesNotMatch(file, /DTEND/);
  assert.ok(file.replaceAll('\r\n ', '').includes(name));
  assert.ok(file.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
});
