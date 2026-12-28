import { dateLabel, timeRange, type Call } from './domain';
import { instrumentName, type Locale } from './i18n';
import type { Substitute } from './substitutes';

export const invitationMessageLimit = 500;

export function defaultConfirmationMessage(name: string, locale: Locale) {
  const first = name.trim().split(/\s+/)[0];
  return locale === 'da'
    ? `Hej ${first}, tak fordi du træder til!`
    : `Hi ${first}, thanks for filling in!`;
}

export function defaultInvitationMessage(name: string, locale: Locale) {
  const first = name.trim().split(/\s+/)[0];
  return locale === 'da'
    ? `Hej ${first}, kan du vikariere for mig? På forhånd tak!`
    : `Hi ${first}, could you cover for me? I’d really appreciate it!`;
}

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
  details?: { sender: string; venue: string; message?: string },
) {
  const part = call.position || instrumentName(call.instrument, locale);
  const date = dateLabel(call.call_at, locale);
  const time = timeRange(call, locale);
  const subject = [call.ensemble_name, part, date].join(' · ').replace(/[\r\n]/g, ' ');
  const message =
    locale === 'da'
      ? `Hej ${contact.name}, kan du vikariere hos ${call.ensemble_name} (${part}) ${date} kl. ${time}?\r\n\r\nSe detaljer og svar på dit personlige link:\r\n${url}`
      : `Hi ${contact.name}, can you play with ${call.ensemble_name} (${part}) on ${date} at ${time}?\r\n\r\nView details and reply using your personal link:\r\n${url}`;
  const body = encodeURIComponent(
    details?.message !== undefined
      ? [
          details.message,
          subject + ' · ' + time,
          details.venue,
          (locale === 'da' ? 'Svar her: ' : 'Reply here: ') + url,
          details.sender,
        ]
          .filter(Boolean)
          .join('\r\n\r\n')
      : details
        ? locale === 'da'
          ? `Hej ${contact.name}, kan du vikariere for mig i ${call.ensemble_name} (${part}) ${date} kl. ${time}?\r\n${details.venue}\r\n\r\nSvar her: ${url}\r\n\r\n${details.sender}`
          : `Hi ${contact.name}, can you cover for me in ${call.ensemble_name} (${part}) on ${date} at ${time}?\r\n${details.venue}\r\n\r\nReply here: ${url}\r\n\r\n${details.sender}`
        : message,
  );
  const phone = contact.phone.replace(/[^+\d]/g, '');
  return {
    email: contact.email
      ? `mailto:${encodeURIComponent(contact.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${body}`
      : null,
    sms: /^\+?\d{3,}$/.test(phone) ? `sms:${phone}${ios ? '&' : '?'}body=${body}` : null,
  };
}
