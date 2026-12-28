import type { Call } from './domain';
import { callPart, type Locale } from './i18n';

type Event = Pick<
  Call,
  | 'id'
  | 'ensemble_name'
  | 'instrument'
  | 'position'
  | 'venue'
  | 'address'
  | 'call_at'
  | 'end_at'
  | 'published_at'
  | 'filled_at'
>;

function stamp(date: string) {
  return new Date(date).toISOString().replace(/[-:]|\.\d{3}/g, '');
}
function escapeText(value: string) {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
}
// RFC 5545 limits content lines to 75 octets, including continuation spaces.
function fold(line: string) {
  let result = '';
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      result += '\r\n ';
      size = 1;
    }
    result += char;
    size += bytes;
  }
  return result;
}
export function calendarEvent(call: Event, locale: Locale, confirmed: boolean) {
  const location = [call.venue, call.address].filter(Boolean).join(', ');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tutti//Rehearsal//EN',
    'BEGIN:VEVENT',
    'UID:' + call.id + '@tutti.davidhartel.com',
    'DTSTAMP:' + stamp(call.filled_at || call.published_at),
    'DTSTART:' + stamp(call.call_at),
    ...(call.end_at ? ['DTEND:' + stamp(call.end_at)] : []),
    'SUMMARY:' + escapeText(call.ensemble_name + ' · ' + callPart(call, locale)),
    'LOCATION:' + escapeText(location),
    'CLASS:PRIVATE',
    'STATUS:' + (confirmed ? 'CONFIRMED' : 'TENTATIVE'),
    'SEQUENCE:' + (confirmed ? 1 : 0),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
