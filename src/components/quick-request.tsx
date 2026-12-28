'use client';
import { RehearsalTimes } from './rehearsal-times';
import { clockTime } from '@/lib/clock';
import { useEffect, useRef, useState } from 'react';
import { Link2, Mail, MessageCircle, X } from 'lucide-react';
import { callPart, dictionary, instruments, instrumentName, type Locale } from '@/lib/i18n';
import { upcomingRehearsals } from '@/lib/rehearsals';
import { dateLabel, timeRange, TIMEZONE } from '@/lib/domain';
import {
  invitationDrafts,
  defaultInvitationMessage,
  invitationMessageLimit,
} from '@/lib/invitation';
import type { Substitute } from '@/lib/substitutes';
import type { Ensemble } from '@/lib/ensembles';
import { requestSubstitute } from '@/app/substitute-actions';
import { CopyLink } from './copy-link';

export type RequestVenue = Pick<
  Ensemble,
  | 'id'
  | 'venue'
  | 'name'
  | 'rehearsal_days'
  | 'rehearsal_interval'
  | 'rehearsal_from'
  | 'rehearsal_start'
  | 'rehearsal_end'
>;
export function QuickRequest({
  locale,
  ensemble,
  player,
  initialInstrument,
  initialPart,
  close,
  onSent,
}: {
  locale: Locale;
  ensemble: RequestVenue;
  player: Substitute;
  initialInstrument: string;
  initialPart?: number | null;
  close: () => void;
  onSent: (date: string) => void;
}) {
  const t = dictionary(locale);
  const [instrument, setInstrument] = useState(initialInstrument);
  const [part, setPart] = useState(initialPart?.toString() || '');
  const otherInstruments = Object.keys(instruments)
    .filter((key) => key !== instrument)
    .sort(
      (a, b) =>
        Number(b === player.instrument) - Number(a === player.instrument) ||
        instrumentName(a, locale).localeCompare(instrumentName(b, locale), locale),
    );
  const numbers = [1, 2, 3, 4];
  if (instrument === initialInstrument && initialPart && initialPart > 4) numbers.push(initialPart);
  const name = instrumentName(instrument, locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  type Request = NonNullable<Awaited<ReturnType<typeof requestSubstitute>>['request']>;
  const [result, setResult] = useState<{
    request: Request;
    failed: boolean;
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
    setResult({ request, url: link, drafts: channels, failed: via === 'email' });
    if (via === 'copy') {
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      } catch {
        setFallback(true);
      }
    } else {
      const href = via === 'sms' && channels.sms;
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
        <p className="eyebrow">
          {result?.failed ? t.sendUnconfirmed : result ? t.readyToShare : t.askPlayer}
        </p>
        <h2 id="request-title">{player.name}</h2>
        {result ? (
          <p>
            {callPart(result.request, locale)} · {ensemble.name}
          </p>
        ) : (
          <div className="request-part">
            <div className="part-header">
              <p>{ensemble.name}</p>
              <select
                aria-label={t.changeInstrument}
                value=""
                disabled={busy}
                onChange={(event) => {
                  const value = event.target.value;
                  setInstrument(value);
                  setPart(value === initialInstrument ? initialPart?.toString() || '' : '');
                }}
              >
                <option value="" disabled>
                  {t.changeInstrument}
                </option>
                {otherInstruments.map((key) => (
                  <option key={key} value={key}>
                    {instrumentName(key, locale)}
                  </option>
                ))}
              </select>
            </div>
            <div className="part-choice">
              <select
                aria-label={t.requestPart}
                value={part}
                disabled={busy}
                onChange={(event) => setPart(event.target.value)}
              >
                <option value="">{name}</option>
                {numbers.map((number) => (
                  <option key={number} value={number}>
                    {callPart({ instrument, position: String(number) }, locale)}
                  </option>
                ))}
                <option value="custom">{name} …</option>
              </select>
              {part === 'custom' && (
                <input
                  form="quick-request"
                  name="customPart"
                  aria-label={t.partNumber}
                  placeholder={t.partNumber}
                  type="text"
                  inputMode="numeric"
                  pattern="[1-9][0-9]?"
                  maxLength={2}
                  required
                  autoFocus
                  disabled={busy}
                />
              )}
            </div>
          </div>
        )}
      </div>
      {result && drafts && url ? (
        <div className="request-body">
          <strong>
            {dateLabel(result.request.call_at, locale)} · {timeRange(result.request, locale)}
          </strong>
          <p>{result.request.venue}</p>
          <p className="hint" role="status">
            {result.failed ? t.sendFallback : copied ? t.copied : fallback ? t.copy : t.retryDraft}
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
                {t.openDraft}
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
          id="quick-request"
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
                locale,
                via,
                message: fields.get('message') ?? undefined,
                contact: player,
                requested_instrument: instrument,
                part_number: part === 'custom' ? fields.get('customPart') : part,
                date: manual ? other : selected,
                call_time: custom ? clockTime(String(fields.get('call_time') || '')) : start,
                end_time: custom ? clockTime(String(fields.get('end_time') || '')) : end,
              });
              if (response.sent && response.request)
                onSent(
                  callPart(response.request, locale) +
                    ' · ' +
                    dateLabel(response.request.call_at, locale) +
                    ' · ' +
                    timeRange(response.request, locale),
                );
              else if (response.request) await share(response.request, via);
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
            {custom && (
              <RehearsalTimes
                locale={locale}
                start={start}
                end={end}
                request
                onChange={() => setError('')}
              />
            )}
            {!custom && (
              <button
                type="button"
                className="time-summary"
                onClick={() => {
                  setError('');
                  setCustom(true);
                }}
              >
                <strong>
                  {start}–{end}
                </strong>
                <span>{t.changeTime}</span>
              </button>
            )}
            <div className="request-venue">
              <p>{ensemble.venue}</p>
              {custom && start && (
                <button
                  type="button"
                  className="restore-time"
                  onClick={() => {
                    setError('');
                    setCustom(false);
                  }}
                >
                  {t.useRegular}
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="alert">
                {error}
              </p>
            )}
            {player.email && (
              <>
                <label>
                  {t.message}
                  <textarea
                    name="message"
                    rows={3}
                    maxLength={invitationMessageLimit}
                    defaultValue={defaultInvitationMessage(player.name, locale)}
                  />
                </label>
                <p className="hint request-recipient">
                  {t.email} · {player.email}
                </p>
                <button type="submit" className="button request-send" value="email">
                  <Mail /> {busy ? t.sending : t.sendRequest}
                </button>
              </>
            )}
            <div className="draft-actions quick-channels">
              {player.phone && (
                <button className={player.email ? 'button secondary small' : 'button'} value="sms">
                  <MessageCircle /> SMS
                </button>
              )}
              <button className="button secondary small" value="copy">
                <Link2 />
                {t.copy}
              </button>
            </div>
            {busy && !player.email && <span role="status">{t.working}</span>}
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
