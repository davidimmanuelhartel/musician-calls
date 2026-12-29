import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invitationDrafts } from '../src/lib/invitation';
import { substituteSchema } from '../src/lib/substitutes';

const call = {
  id: 'call',
  ensemble_id: 'ensemble',
  ensemble_name: 'Jazz & Co',
  instrument: 'violin',
  position: null,
  call_at: '2030-07-01T14:30:00Z',
};
const contact = { name: 'Søren', email: 'violin+one@example.org', phone: '+45 12-34-56-78' };
const link = 'https://example.org/da/calls/call?invite=private';

test('a contact needs an email or a phone', () => {
  const base = { name: 'Søren', instrument: 'violin', id: crypto.randomUUID() };
  assert.equal(substituteSchema.safeParse(base).success, false);
  assert.equal(substituteSchema.parse({ ...base, email: contact.email }).phone, '');
  assert.equal(substituteSchema.parse({ ...base, phone: contact.phone }).email, '');
  assert.ok(substituteSchema.safeParse({ ...base, phone: contact.phone, email: null }).success);
  assert.equal(substituteSchema.safeParse({ ...base, phone: '...' }).success, false);
});
test('Danish email and SMS carry the same personal link and local time', () => {
  const drafts = invitationDrafts('da', call, contact, link, false);
  const mail = new URL(drafts.email!);
  assert.equal(decodeURIComponent(mail.pathname), contact.email);
  assert.match(mail.searchParams.get('subject')!, /Jazz & Co/);
  const body = mail.searchParams.get('body')!;
  assert.ok(body.startsWith('Hej Søren, kan du spille i stedet for mig?\r\n\r\n'));
  assert.match(body, /16[.:]30/);
  assert.ok(body.endsWith(link));
  assert.match(drafts.sms!, /^sms:\+4512345678\?body=/);
  assert.equal(new URL(drafts.sms!).searchParams.get('body'), body);
});
test('only available channels are offered and iOS uses its SMS separator', () => {
  const email = invitationDrafts('en', call, { ...contact, phone: '' }, link, false);
  assert.equal(email.sms, null);
  assert.match(new URL(email.email!).searchParams.get('body')!, /Hi Søren/);
  const sms = invitationDrafts('en', call, { ...contact, email: null }, link, true);
  assert.equal(sms.email, null);
  assert.match(sms.sms!, /^sms:\+4512345678&body=/);
});

test('email and SMS show the complete rehearsal time', () => {
  const drafts = invitationDrafts(
    'en',
    {
      id: '1',
      ensemble_id: '2',
      ensemble_name: 'Test',
      instrument: 'violin',
      position: null,
      call_at: '2030-07-01T16:30:00Z',
      end_at: '2030-07-01T19:00:00Z',
    },
    { name: 'Sam', phone: '+4512345678', email: 'sam@example.org' },
    'https://example.org',
    false,
  );
  for (const link of [drafts.email, drafts.sms])
    assert.match(decodeURIComponent(link!), /18:30–21:00/);
});

test('direct requests include the sender and venue in both languages', () => {
  for (const locale of ['en', 'da'] as const) {
    const { email, sms } = invitationDrafts(locale, call, contact, link, false, {
      sender: 'Mia Bell',
      venue: 'Studio 3',
    });
    for (const channel of [email, sms]) {
      const body = new URL(channel!).searchParams.get('body')!;
      for (const part of ['Mia Bell', 'Studio 3', contact.name, call.ensemble_name, link])
        assert.ok(body.includes(part));
    }
  }
});
test('manual drafts include a numbered part with the instrument', () => {
  const drafts = invitationDrafts(
    'da',
    { ...call, instrument: 'trombone', position: '2' },
    contact,
    link,
    false,
    { sender: 'Ada', venue: 'Hall', message: 'Hej!' },
  );
  for (const url of [drafts.email, drafts.sms]) {
    const body = new URL(url!).searchParams.get('body')!;
    assert.match(body, /^Hej!\r\n\r\nJazz & Co · Basun 2/);
  }
});
