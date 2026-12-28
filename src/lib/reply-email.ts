import { dateLabel, timeRange, type Answer } from './domain';
import { dictionary, instrumentName, type Locale } from './i18n';
import type { Database } from './database.types';

type RequestDetails = Pick<
  Database['public']['Tables']['calls']['Row'],
  'id' | 'ensemble_name' | 'instrument' | 'position' | 'call_at' | 'end_at'
>;

export function replyEmail(
  call: RequestDetails,
  name: string,
  answer: Answer,
  previous: Answer | undefined,
  locale: Locale,
  origin: string,
) {
  const t = dictionary(locale);
  const labels = { available: t.yesReply, unavailable: t.noReply, maybe: t.maybe };
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
  const part = clean(call.position || instrumentName(call.instrument, locale));
  const when = dateLabel(call.call_at, locale);
  const status = previous ? labels[previous] + ' → ' + labels[answer] : labels[answer];
  const subject = `${clean(name)} · ${status} · ${part} · ${when}`;
  const link = new URL('/' + locale + '/dashboard/' + call.id, origin).href;
  const action =
    answer === 'available'
      ? locale === 'da'
        ? 'Se svaret og bekræft pladsen i Tutti'
        : 'Review the reply and confirm the player in Tutti'
      : locale === 'da'
        ? 'Se forespørgslen i Tutti'
        : 'View the request in Tutti';
  const text = [
    clean(call.ensemble_name) + ' · ' + part,
    when + ' · ' + timeRange(call, locale),
    '',
    clean(name) + ' · ' + status,
    '',
    action,
    link,
  ].join('\n');
  return { subject, text };
}
