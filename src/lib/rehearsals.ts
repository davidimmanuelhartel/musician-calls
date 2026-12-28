import { Temporal } from '@js-temporal/polyfill';
import { eventTimes, TIMEZONE } from './domain';
import type { Ensemble } from './ensembles';
import type { Locale } from './i18n';

export type Schedule = Pick<Ensemble, 'rehearsal_days' | 'rehearsal_start' | 'rehearsal_end'> &
  Partial<Pick<Ensemble, 'rehearsal_interval' | 'rehearsal_from'>>;
export const cycles = {
  en: ['Every week', 'Every 2 weeks', 'Every 3 weeks'],
  da: ['Hver uge', 'Hver 2. uge', 'Hver 3. uge'],
};
export function weekday(day: number, locale: Locale, weekday: 'short' | 'long' = 'short') {
  return new Intl.DateTimeFormat(locale === 'da' ? 'da-DK' : 'en-GB', {
    weekday,
    timeZone: 'UTC',
  }).format(Date.UTC(2024, 0, day));
}
export function regularLabel(schedule: Schedule, locale: Locale) {
  const days = schedule.rehearsal_days.map((d) => weekday(d, locale)).join(', ');
  const time =
    schedule.rehearsal_start && schedule.rehearsal_end
      ? schedule.rehearsal_start.slice(0, 5) + '–' + schedule.rehearsal_end.slice(0, 5)
      : '';
  const interval = schedule.rehearsal_interval ?? 1;
  return [days, time, interval > 1 && cycles[locale][interval - 1]].filter(Boolean).join(' · ');
}

export function upcomingRehearsals(schedule: Schedule, now = Date.now()) {
  const today = Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(TIMEZONE)
    .toPlainDate();
  const dates: string[] = [];
  const start = schedule.rehearsal_start?.slice(0, 5),
    end = schedule.rehearsal_end?.slice(0, 5);
  if (start && end && schedule.rehearsal_days.length) {
    const interval = schedule.rehearsal_interval ?? 1;
    const anchor = schedule.rehearsal_from
      ? Temporal.PlainDate.from(schedule.rehearsal_from)
      : today;
    const monday = anchor.subtract({ days: anchor.dayOfWeek - 1 });
    const first = Temporal.PlainDate.compare(today, anchor) < 0 ? anchor : today;
    // Count calendar weeks in Copenhagen, including across year and DST boundaries.
    for (let offset = 0; offset <= 35 * interval && dates.length < 3; offset++) {
      const day = first.add({ days: offset });
      if (Math.floor(monday.until(day).days / 7) % interval !== 0) continue;
      if (!schedule.rehearsal_days.includes(day.dayOfWeek)) continue;
      const date = day.toString();
      try {
        eventTimes({ date, call_time: start, end_time: end, performance_time: '' }, now);
        dates.push(date);
      } catch {
        continue;
      }
    }
  }
  return { today: today.toString(), dates };
}
