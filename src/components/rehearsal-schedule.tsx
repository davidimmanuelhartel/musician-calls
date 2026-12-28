'use client';
import { RehearsalTimes } from './rehearsal-times';
import { clockTime } from '@/lib/clock';
import { useRef, useState } from 'react';
import { CalendarDays, Pencil, X } from 'lucide-react';
import { dictionary, type Locale } from '@/lib/i18n';
import { cycles, upcomingRehearsals, regularLabel, weekday, type Schedule } from '@/lib/rehearsals';
import { saveRehearsal } from '@/app/ensemble-actions';

export function scheduleValues(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    rehearsal_interval: Number(data.get('rehearsal_interval') || 1),
    rehearsal_from: data.get('rehearsal_from') || null,
    rehearsal_days: data.getAll('rehearsal_days').map(Number),
    rehearsal_start: clockTime(String(data.get('rehearsal_start') || '')),
    rehearsal_end: clockTime(String(data.get('rehearsal_end') || '')),
  };
}
export function ScheduleFields({ locale, schedule }: { locale: Locale; schedule?: Schedule }) {
  const t = dictionary(locale);
  const [days, setDays] = useState(schedule?.rehearsal_days ?? []);
  const [interval, setIntervalWeeks] = useState(schedule?.rehearsal_interval ?? 1);
  const [anchor, setAnchor] = useState(schedule?.rehearsal_from ?? '');
  const [times, setTimes] = useState([schedule?.rehearsal_start, schedule?.rehearsal_end]);
  const weekly = {
    rehearsal_days: days,
    rehearsal_start: times[0] || null,
    rehearsal_end: times[1] || null,
  };
  const recurring = days.length > 0 && interval > 1;
  const preview =
    recurring && anchor && /^\d{4}-\d{2}-\d{2}$/.test(anchor)
      ? upcomingRehearsals({ ...weekly, rehearsal_interval: interval, rehearsal_from: anchor })
          .dates
      : [];
  return (
    <div className="schedule-fields">
      <fieldset>
        <legend>{t.repeatDays}</legend>
        <div className="weekdays">
          {[1, 2, 3, 4, 5, 6, 7].map((day) => (
            <label key={day}>
              <input
                type="checkbox"
                className="sr-only"
                aria-label={weekday(day, locale, 'long')}
                name="rehearsal_days"
                value={day}
                checked={days.includes(day)}
                onChange={(e) =>
                  setDays(e.target.checked ? [...days, day] : days.filter((d) => d !== day))
                }
              />
              <span>{weekday(day, locale).replace('.', '')}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {!days.length ? (
        <p className="hint">{t.noRepeat}</p>
      ) : (
        <div className="rehearsal-cycle">
          <label>
            {t.repeat}
            <select
              name="rehearsal_interval"
              value={interval}
              onChange={(e) => {
                setIntervalWeeks(Number(e.target.value));
                if (!anchor) {
                  const { dates, today } = upcomingRehearsals({
                    ...weekly,
                    rehearsal_start: weekly.rehearsal_start || '23:58',
                    rehearsal_end: weekly.rehearsal_end || '23:59',
                  });
                  setAnchor(dates[0] || today);
                }
              }}
            >
              {cycles[locale].map((label, i) => (
                <option key={label} value={i + 1}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {recurring && (
            <label>
              {t.starting}
              <input
                type="date"
                name="rehearsal_from"
                required
                min="1900-01-01"
                max="9999-12-31"
                value={anchor}
                onChange={(e) => setAnchor(e.target.value)}
              />
            </label>
          )}
        </div>
      )}
      <RehearsalTimes
        locale={locale}
        onChange={(start, end) => setTimes([start, end])}
        start={schedule?.rehearsal_start?.slice(0, 5)}
        end={schedule?.rehearsal_end?.slice(0, 5)}
      />
      {preview.length > 0 && (
        <div className="cycle-preview" aria-live="polite">
          <strong>{t.chooseRehearsal}</strong>
          <div>
            {preview.map((date) => (
              <time key={date} dateTime={date}>
                {new Intl.DateTimeFormat(locale === 'da' ? 'da-DK' : 'en-GB', {
                  day: 'numeric',
                  month: 'short',
                  timeZone: 'UTC',
                }).format(new Date(date))}
              </time>
            ))}
          </div>
        </div>
      )}
      <p className="hint">{t.timezone}</p>
    </div>
  );
}
export function ScheduleButton({
  locale,
  schedule,
  id,
}: {
  locale: Locale;
  schedule: Schedule;
  id: string;
}) {
  const t = dictionary(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <button
        className="schedule-button"
        type="button"
        onClick={() => {
          setError('');
          setSession((n) => n + 1);
          dialog.current?.showModal();
        }}
      >
        <CalendarDays size={17} />
        {schedule.rehearsal_days.length ? regularLabel(schedule, locale) : t.setSchedule}
        <Pencil size={14} />
      </button>
      <dialog
        ref={dialog}
        className="request-sheet"
        aria-labelledby="schedule-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <button
          type="button"
          className="dismiss"
          disabled={busy}
          onClick={() => dialog.current?.close()}
          aria-label={t.closeSheet}
        >
          <X />
        </button>
        <div className="request-title">
          <h2 id="schedule-title">{t.rehearsal}</h2>
        </div>
        <form
          className="request-body"
          key={regularLabel(schedule, locale) + session}
          onSubmit={async (e) => {
            e.preventDefault();
            const input = scheduleValues(e.currentTarget);
            setError('');
            setBusy(true);
            try {
              const result = await saveRehearsal(id, input);
              if (result.error)
                setError(
                  input.rehearsal_days.length && !input.rehearsal_start
                    ? t.scheduleError
                    : t[result.error],
                );
              else dialog.current?.close();
            } catch {
              setError(t.genericError);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <ScheduleFields locale={locale} schedule={schedule} />
            {error && (
              <p role="alert" className="alert">
                {error}
              </p>
            )}
            <button className="button">{busy ? t.working : t.saveChanges}</button>
          </fieldset>
        </form>
      </dialog>
    </>
  );
}
