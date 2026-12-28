'use client';
import { useEffect, useRef, useState } from 'react';
import { Link2, Mail, MessageCircle, X } from 'lucide-react';
import { dictionary, instrumentName, type Locale } from '@/lib/i18n';
import { upcomingRehearsals } from '@/lib/rehearsals';
import { dateLabel, timeRange, TIMEZONE } from '@/lib/domain';
import { invitationDrafts } from '@/lib/invitation';
import type { Substitute } from '@/lib/substitutes';
import type { Ensemble } from '@/lib/ensembles';
import { requestSubstitute } from '@/app/substitute-actions';
import { CopyLink } from './copy-link';

export type RequestVenue = Pick<
  Ensemble,
  'id' | 'venue' | 'name' | 'rehearsal_days' | 'rehearsal_start' | 'rehearsal_end'
>;
export function QuickRequest({
  locale,
  ensemble,
  player,
  close,
}: {
  locale: Locale;
  ensemble: RequestVenue;
  player: Substitute;
  close: () => void;
}) {
  const t = dictionary(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  type Request = NonNullable<Awaited<ReturnType<typeof requestSubstitute>>['request']>;
  const [result, setResult] = useState<{
    request: Request;
    url: string;
    drafts: ReturnType<typeof invitationDrafts>;
  }>();
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [{ dates, today }] = useState(() => upcomingRehearsals(ensemble));
  const [selected, setSelected] = useState(dates[0] || '');
  const [other, setOther] = useState('');
  const [manual, setManual] = useState(!dates.length);
  const formatter = new Intl.DateTimeFormat(locale === 'da' ? 'da-DK' : 'en-GB', {
    timeZone: TIMEZONE,
    day: 'numeric',
    month: 'short',
  });
  const dayFormat = new Intl.DateTimeFormat(locale === 'da' ? 'da-DK' : 'en-GB', {
    timeZone: TIMEZONE,
    weekday: 'short',
  });
  const start = ensemble.rehearsal_start?.slice(0, 5) || '';
  const end = ensemble.rehearsal_end?.slice(0, 5) || '';
  const [custom, setCustom] = useState(!start);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const { url, drafts } = result || {};
  async function share(request: Request, via: string) {
    const link = new URL(
      `/${locale}/calls/${request.id}?invite=${request.token}`,
      window.location.origin,
    ).href;
    const channels = invitationDrafts(
      locale,
      request,
      player,
      link,
      /iPhone|iPad|iPod/.test(navigator.userAgent),
      request,
    );
    setResult({ request, url: link, drafts: channels });
    if (via === 'copy') {
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      } catch {
        setFallback(true);
      }
    } else {
      const href = via === 'sms' ? channels.sms : channels.email;
      if (href) window.open(href, '_blank', 'noopener,noreferrer');
    }
  }
  return (
    <dialog
      className="request-sheet"
      ref={dialog}
      aria-labelledby="request-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <button
        type="button"
        className="dismiss"
        onClick={close}
        disabled={busy}
        aria-label={t.closeSheet}
      >
        <X />
      </button>
      <div className="request-title">
        <p className="eyebrow">{result ? t.readyToShare : t.askPlayer}</p>
        <h2 id="request-title">{player.name}</h2>
        <p>
          {instrumentName(player.instrument, locale)} · {ensemble.name}
        </p>
      </div>
      {result && drafts && url ? (
        <div className="request-body">
          <strong>
            {dateLabel(result.request.call_at, locale)} · {timeRange(result.request, locale)}
          </strong>
          <p>{result.request.venue}</p>
          <p className="hint" role="status">
            {copied ? t.copied : fallback ? t.copy : t.retryDraft}
          </p>
          {fallback && (
            <input readOnly aria-label={t.copy} value={url} onFocus={(e) => e.target.select()} />
          )}
          <div className="draft-actions">
            {drafts.email && (
              <a
                target="_blank"
                rel="noopener noreferrer"
                className="button small"
                href={drafts.email}
              >
                <Mail />
                {t.email}
              </a>
            )}
            {drafts.sms && (
              <a
                target="_blank"
                rel="noopener noreferrer"
                className="button small"
                href={drafts.sms}
              >
                <MessageCircle />
                SMS
              </a>
            )}
            <CopyLink path={url} locale={locale} />
          </div>
        </div>
      ) : (
        <form
          className="request-body"
          onChange={() => setError('')}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const via = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
            if (!via) return;
            const fields = new FormData(e.currentTarget);
            setBusy(true);
            setError('');
            try {
              const response = await requestSubstitute({
                ensemble: ensemble.id,
                contact: player,
                date: manual ? other : selected,
                call_time: custom ? fields.get('call_time') : start,
                end_time: custom ? fields.get('end_time') : end,
              });
              if (response.request) await share(response.request, via);
              else setError(t[response.error]);
            } catch {
              setError(t.requestFailed);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            {!!dates.length && (
              <div className="date-picker">
                <strong>{t.chooseRehearsal}</strong>
                <div className="date-choices">
                  {dates.map((date) => {
                    const value = new Date(date + 'T12:00:00Z');
                    return (
                      <button
                        key={date}
                        type="button"
                        aria-pressed={!manual && selected === date}
                        aria-label={dateLabel(value.toISOString(), locale)}
                        onClick={() => {
                          setManual(false);
                          setSelected(date);
                          setError('');
                        }}
                      >
                        <span>{dayFormat.format(value)}</span>
                        <strong>{formatter.format(value)}</strong>
                      </button>
                    );
                  })}
                </div>
                {!manual && (
                  <button
                    type="button"
                    className="alternate-date"
                    onClick={() => {
                      setManual(true);
                      setError('');
                    }}
                  >
                    {t.otherDate}
                  </button>
                )}
              </div>
            )}
            {manual && (
              <label className="field date-field">
                {dates.length ? t.otherDate : t.date}
                <input
                  name="date"
                  type="date"
                  required
                  min={today}
                  value={other}
                  onChange={(e) => {
                    setOther(e.target.value);
                    setError('');
                  }}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      /* Native date input remains available. */
                    }
                  }}
                />
              </label>
            )}
            {custom ? (
              <div className="time-pair">
                <label className="field">
                  {t.startTime}
                  <input required name="call_time" type="time" defaultValue={start} />
                </label>
                <label className="field">
                  {t.endTime} ({t.optional})<input name="end_time" type="time" defaultValue={end} />
                </label>
              </div>
            ) : null}
            {start && (
              <div className="regular-time">
                <strong>
                  {start}–{end}
                </strong>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setCustom(!custom);
                  }}
                >
                  {custom ? t.useRegular : t.changeTime}
                </button>
              </div>
            )}
            <p>{ensemble.venue}</p>
            <p className="hint">{t.sendVia}</p>
            {error && (
              <p role="alert" className="alert">
                {error}
              </p>
            )}
            <div className="draft-actions quick-channels">
              {player.phone && (
                <button className="button" value="sms">
                  <MessageCircle />
                  SMS
                </button>
              )}
              {player.email && (
                <button className="button" value="email">
                  <Mail />
                  {t.email}
                </button>
              )}
              <button className="button secondary" value="copy">
                <Link2 />
                {t.copy}
              </button>
            </div>
            {busy && <span role="status">{t.working}</span>}
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
