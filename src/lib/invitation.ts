import { dateLabel, timeRange, type Call } from './domain';
import { instrumentName, type Locale } from './i18n';
import type { Substitute } from './substitutes';

export type InvitationCall = Pick<
  Call,
  'id' | 'ensemble_id' | 'ensemble_name' | 'position' | 'instrument' | 'call_at' | 'end_at'
>;

export function invitationDrafts(
  locale: Locale,
  call: InvitationCall,
  contact: Pick<Substitute, 'name' | 'email' | 'phone'>,
  url: string,
  ios: boolean,
) {
  const part = call.position || instrumentName(call.instrument, locale);
  const date = dateLabel(call.call_at, locale);
  const time = timeRange(call, locale);
  const subject = [call.ensemble_name, part, date].join(' · ').replace(/[\r\n]/g, ' ');
  const message =
    locale === 'da'
      ? `Hej ${contact.name}, kan du vikariere hos ${call.ensemble_name} (${part}) ${date} kl. ${time}?\r\n\r\nSe detaljer og svar på dit personlige link:\r\n${url}`
      : `Hi ${contact.name}, can you play with ${call.ensemble_name} (${part}) on ${date} at ${time}?\r\n\r\nView details and reply using your personal link:\r\n${url}`;
  const body = encodeURIComponent(message);
  const phone = contact.phone.replace(/[^+\d]/g, '');
  return {
    email: contact.email
      ? `mailto:${encodeURIComponent(contact.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${body}`
      : null,
    sms: /^\+?\d{3,}$/.test(phone) ? `sms:${phone}${ios ? '&' : '?'}body=${body}` : null,
  };
}
