import { Temporal } from '@js-temporal/polyfill';
import { eventTimes, TIMEZONE } from './domain';
import type { Ensemble } from './ensembles';
import type { Locale } from './i18n';

export type Schedule = Pick<Ensemble, 'rehearsal_days' | 'rehearsal_start' | 'rehearsal_end'>;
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
  return [days, time].filter(Boolean).join(' · ');
}

export function upcomingRehearsals(schedule: Schedule, now = Date.now()) {
  const today = Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(TIMEZONE)
    .toPlainDate();
  const dates: string[] = [];
  const start = schedule.rehearsal_start?.slice(0, 5),
    end = schedule.rehearsal_end?.slice(0, 5);
  if (start && end && schedule.rehearsal_days.length) {
    // Four weeks allow one skipped occurrence at the daylight saving transition.
    for (let offset = 0; offset <= 28 && dates.length < 3; offset++) {
      const day = today.add({ days: offset });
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
