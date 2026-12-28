'use client';
import { useRef, useState } from 'react';
import { CalendarDays, Pencil, X } from 'lucide-react';
import { dictionary, type Locale } from '@/lib/i18n';
import { regularLabel, weekday, type Schedule } from '@/lib/rehearsals';
import { saveRehearsal } from '@/app/ensemble-actions';

export function scheduleValues(form: HTMLFormElement) {
  const data = new FormData(form);
  return {
    rehearsal_days: data.getAll('rehearsal_days').map(Number),
    rehearsal_start: String(data.get('rehearsal_start') || ''),
    rehearsal_end: String(data.get('rehearsal_end') || ''),
  };
}
export function ScheduleFields({ locale, schedule }: { locale: Locale; schedule?: Schedule }) {
  const t = dictionary(locale);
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
                defaultChecked={schedule?.rehearsal_days.includes(day)}
              />
              <span>{weekday(day, locale).replace('.', '')}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="hint">{t.noRepeat}</p>
      <div className="time-pair">
        <label className="field">
          {t.startTime}
          <input
            type="time"
            name="rehearsal_start"
            defaultValue={schedule?.rehearsal_start?.slice(0, 5)}
          />
        </label>
        <label className="field">
          {t.endTime}
          <input
            type="time"
            name="rehearsal_end"
            defaultValue={schedule?.rehearsal_end?.slice(0, 5)}
          />
        </label>
      </div>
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <>
      <button
        className="schedule-button"
        type="button"
        onClick={() => {
          setError('');
          dialog.current?.querySelector('form')?.reset();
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
          key={regularLabel(schedule, locale)}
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
