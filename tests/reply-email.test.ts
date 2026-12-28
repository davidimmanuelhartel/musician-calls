import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replyEmail } from '../src/lib/reply-email';

const call = {
  id: crypto.randomUUID(),
  ensemble_name: 'City Band',
  instrument: 'trombone',
  position: '2nd Trombone',
  call_at: '2032-09-18T14:30:00Z',
  end_at: '2032-09-18T17:00:00Z',
};
test('reply email includes local time and the authenticated request, without an invitation', () => {
  const mail = replyEmail(
    call,
    'Ella\r\nLarsen',
    'available',
    undefined,
    'en',
    'https://example.org/',
  );
  assert.match(mail.subject, /Ella Larsen · Yes · 2nd Trombone/);
  assert.match(mail.text, /City Band/);
  assert.match(mail.text, /16:30–19:00/);
  assert.ok(mail.text.endsWith('https://example.org/en/dashboard/' + call.id));
  assert.doesNotMatch(mail.text, /invite=/);
});
test('a change from yes is explicit and no longer suggests confirming the musician', () => {
  for (const [choice, label] of [
    ['maybe', 'Måske'],
    ['unavailable', 'Nej'],
  ] as const) {
    const mail = replyEmail(call, 'Ella', choice, 'available', 'da', 'https://example.org');
    assert.ok(mail.subject.includes('Ja → ' + label));
    assert.ok(mail.text.includes('/da/dashboard/'));
    assert.doesNotMatch(mail.text, /bekræft/);
  }
});
