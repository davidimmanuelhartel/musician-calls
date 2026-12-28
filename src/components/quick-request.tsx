'use client';
import { useEffect, useRef, useState } from 'react';
import { Mail, MessageCircle, X } from 'lucide-react';
import { dictionary, instrumentName, type Locale } from '@/lib/i18n';
import { dateLabel, timeRange, TIMEZONE } from '@/lib/domain';
import { invitationDrafts } from '@/lib/invitation';
import type { Substitute } from '@/lib/substitutes';
import type { Ensemble } from '@/lib/ensembles';
import { requestSubstitute } from '@/app/substitute-actions';
import { CopyLink } from './copy-link';

export type RequestVenue = Pick<
  Ensemble,
  'id' | 'venue' | 'name' | 'rehearsal_start' | 'rehearsal_end'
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
  const [result, setResult] = useState<Awaited<ReturnType<typeof requestSubstitute>>['request']>();
  const start = ensemble.rehearsal_start?.slice(0, 5) || '';
  const end = ensemble.rehearsal_end?.slice(0, 5) || '';
  const [custom, setCustom] = useState(!start);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const url = result
    ? new URL(`/${locale}/calls/${result.id}?invite=${result.token}`, window.location.origin).href
    : '';
  const drafts =
    result &&
    invitationDrafts(
      locale,
      result,
      player,
      url,
      /iPhone|iPad|iPod/.test(navigator.userAgent),
      result,
    );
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
      {result && drafts ? (
        <div className="request-body">
          <strong>
            {dateLabel(result.call_at, locale)} · {timeRange(result, locale)}
          </strong>
          <p>{result.venue}</p>
          <p className="hint">{t.sendHint}</p>
          <div className="draft-actions">
            {drafts.email && (
              <a className="button small" href={drafts.email}>
                <Mail />
                {t.email}
              </a>
            )}
            {drafts.sms && (
              <a className="button small" href={drafts.sms}>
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
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const fields = new FormData(e.currentTarget);
            setBusy(true);
            setError('');
            try {
              const response = await requestSubstitute({
                ensemble: ensemble.id,
                contact: player,
                date: fields.get('date'),
                call_time: custom ? fields.get('call_time') : start,
                end_time: custom ? fields.get('end_time') : end,
              });
              if (response.request) setResult(response.request);
              else setError(t[response.error]);
            } catch {
              setError(t.requestFailed);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy}>
            <label className="field">
              {t.date}
              <input
                name="date"
                type="date"
                required
                min={new Intl.DateTimeFormat('sv-SE', { timeZone: TIMEZONE }).format(new Date())}
              />
            </label>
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
                <button type="button" onClick={() => setCustom(!custom)}>
                  {custom ? t.useRegular : t.changeTime}
                </button>
              </div>
            )}
            <p>{ensemble.venue}</p>
            <p className="hint">{t.draftHint}</p>
            {error && (
              <p role="alert" className="alert">
                {error}
              </p>
            )}
            <button className="button">{busy ? t.working : t.prepareRequest}</button>
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
