'use client';
import { useId, useState } from 'react';
import { clockTime, shiftClock } from '@/lib/clock';
import { dictionary, type Locale } from '@/lib/i18n';

export function RehearsalTimes({
  locale,
  start = '',
  end = '',
  request = false,
  onChange,
}: {
  locale: Locale;
  start?: string;
  end?: string;
  request?: boolean;
  onChange?: (start: string, end: string) => void;
}) {
  const t = dictionary(locale);
  const id = useId();
  const [times, setTimes] = useState([start, end]);
  const [from, to] = times.map(clockTime);
  const orderError = from && to && to <= from;
  function change(index: number, value: string) {
    const next = times.map((time, i) => (i === index ? value : time));
    setTimes(next);
    onChange?.(clockTime(next[0]), clockTime(next[1]));
  }
  return (
    <div className="rehearsal-times">
      {times.map((value, i) => {
        const label = i ? t.endTime : t.startTime;
        const field = id + i;
        const step = (delta: number) => {
          const next = shiftClock(value, delta);
          const sign = delta < 0 ? '−15' : '+15';
          return (
            <button
              type="button"
              disabled={!next}
              aria-label={label + ' ' + sign + ' min'}
              onClick={() => change(i, next)}
            >
              {sign}
            </button>
          );
        };
        return (
          <div className="clock-row" key={field}>
            <label htmlFor={field}>
              {label}
              {request && i === 1 && <small>{t.optional}</small>}
            </label>
            <div className="clock-stepper">
              {step(-15)}
              <input
                id={field}
                name={
                  request ? (i ? 'end_time' : 'call_time') : i ? 'rehearsal_end' : 'rehearsal_start'
                }
                inputMode="numeric"
                autoComplete="off"
                placeholder={locale === 'da' ? 'TT:MM' : 'HH:MM'}
                maxLength={5}
                required={request && !i}
                value={value}
                onFocus={(event) => event.target.select()}
                onChange={(event) => change(i, event.target.value)}
                onBlur={() => {
                  if (clockTime(value)) change(i, clockTime(value));
                }}
                ref={(input) => {
                  input?.setCustomValidity(
                    value && !clockTime(value)
                      ? t.clockError
                      : i && orderError
                        ? t.endAfterStart
                        : '',
                  );
                }}
              />
              {step(15)}
            </div>
          </div>
        );
      })}
      {orderError && (
        <p className="clock-error" role="alert">
          {t.endAfterStart}
        </p>
      )}
    </div>
  );
}
