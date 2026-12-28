import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmationEmail, invitationEmail, replyEmail } from '../src/lib/reply-email';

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
test('private invitation offers one reply link, with no login or automatic answer', () => {
  const token = 'a'.repeat(64);
  for (const locale of ['en', 'da'] as const) {
    const mail = invitationEmail(
      { ...call, sender: 'Ada <img>', venue: 'Main Hall', address: 'Test Road', token },
      locale,
      'https://tutti.davidhartel.com',
    );
    const link =
      'https://tutti.davidhartel.com/' + locale + '/calls/' + call.id + '?invite=' + token;
    assert.ok(mail.text.includes(link));
    assert.ok(mail.html.includes('href="' + link + '"'));
    const calendar = link.replace('?invite=', '/tutti.ics?invite=');
    assert.ok(mail.html.includes('href="' + calendar + '"'));
    assert.ok(mail.text.includes(calendar));
    assert.equal(mail.html.match(/href=/g)?.length, 2);
    assert.ok(mail.html.includes(locale === 'en' ? 'Reply in Tutti' : 'Svar i Tutti'));
    assert.ok(mail.html.includes('Ada &lt;img&gt;'));
    assert.doesNotMatch(mail.html, /dashboard|<img|availability=/);
    assert.doesNotMatch(mail.subject, /invite=/);
  }
});
test('personal invitation preserves line breaks, escapes markup and allows an empty note', () => {
  const data = { ...call, sender: 'Ada', venue: 'Main Hall', address: null, token: 'a'.repeat(64) };
  const message = 'Hej!\n<b>Tak</b> & vi ses';
  const mail = invitationEmail({ ...data, message }, 'da', 'https://example.org');
  assert.ok(mail.text.includes(message));
  assert.match(mail.html, /Hej!<br>&lt;b&gt;Tak&lt;\/b&gt; &amp; vi ses/);
  assert.ok(mail.html.includes('Fra Ada'));
  assert.deepEqual(
    invitationEmail({ ...data, message: '  ' }, 'en', 'https://example.org'),
    invitationEmail(data, 'en', 'https://example.org'),
  );
});
test('confirmation notes stay in the body and preserve line breaks safely', () => {
  const data = { ...call, venue: 'Hall', address: null };
  const note = 'Room 3 & 4\n<sheet music> https://example.org/music';
  for (const locale of ['en', 'da'] as const) {
    const standard = confirmationEmail(data, locale);
    const mail = confirmationEmail(data, locale, note);
    assert.equal(mail.subject, standard.subject);
    assert.ok(mail.text.includes(note));
    assert.match(mail.html, /Room 3 &amp; 4<br>&lt;sheet music&gt; https:\/\/example.org\/music/);
    assert.deepEqual(confirmationEmail(data, locale, '  '), standard);
  }
});
test('a request keeps the chosen chair through invitation, reply and confirmation', () => {
  const data = {
    ...call,
    position: '3',
    venue: 'Hall',
    address: null,
    sender: 'Ada',
    token: 'a'.repeat(64),
  };
  for (const locale of ['en', 'da'] as const) {
    const name = locale === 'da' ? 'Basun 3' : 'Trombone 3';
    for (const mail of [
      invitationEmail(data, locale, 'https://example.org'),
      replyEmail(data, 'Sam', 'available', undefined, locale, 'https://example.org'),
      confirmationEmail(data, locale),
    ]) {
      for (const body of [mail.subject, mail.html, mail.text])
        assert.ok(body.includes(name), mail.subject);
    }
  }
});
