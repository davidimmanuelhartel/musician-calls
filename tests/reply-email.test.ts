import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmationEmail, replyEmail } from '../src/lib/reply-email';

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
    assert.ok(mail.html.includes('Tidligere svar · Ja'));
    assert.ok(mail.html.includes(label));
    assert.doesNotMatch(mail.html, /Bekræft/);
  }
});
test('HTML reply escapes names and links only to the private dashboard', () => {
  const mail = replyEmail(
    { ...call, ensemble_name: 'City & Band', position: '<b>Solo</b>' },
    'Ella <img src=x>',
    'available',
    undefined,
    'en',
    'https://example.org',
  );
  assert.match(mail.html, /City &amp; Band/);
  assert.match(mail.html, /&lt;b&gt;Solo/);
  assert.doesNotMatch(mail.html, /<img|invite=/);
  assert.ok(mail.html.includes('href="https://example.org/en/dashboard/' + call.id + '"'));
  assert.match(mail.html, /16:30–19:00/);
  assert.match(mail.html, /can play/);
});
test('confirmed players get a self-contained ticket without a private dashboard link', () => {
  for (const locale of ['en', 'da'] as const) {
    const mail = confirmationEmail(
      { ...call, venue: 'Hall & Stage', address: '<Street> 7' },
      locale,
    );
    assert.ok(mail.subject.includes(locale === 'en' ? 'Confirmed' : 'Bekræftet'));
    assert.ok(mail.html.includes('Hall &amp; Stage'));
    assert.ok(mail.html.includes('&lt;Street&gt; 7'));
    for (const body of [mail.html, mail.text]) {
      assert.ok(body.includes(locale === 'da' ? '16.30–19.00' : '16:30–19:00'));
      assert.match(body, /City Band/);
      assert.match(body, /2nd Trombone/);
      assert.doesNotMatch(body, /dashboard|invite=|href=/);
    }
  }
});
