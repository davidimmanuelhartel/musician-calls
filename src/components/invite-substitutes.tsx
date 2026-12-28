'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Mail, MessageCircle, Plus } from 'lucide-react';
import { dictionary, type Locale } from '@/lib/i18n';
import { invitationDrafts, type InvitationCall } from '@/lib/invitation';
import { substituteSchema, type Substitute } from '@/lib/substitutes';
import { inviteSubstitute, saveSubstitute } from '@/app/substitute-actions';
import { CopyLink } from './copy-link';

type Contact = Pick<Substitute, 'id' | 'name' | 'phone' | 'email'>;

export function InviteSubstitutes({
  locale,
  call,
  substitutes,
  direct = false,
  details,
}: {
  locale: Locale;
  call: InvitationCall;
  substitutes: Substitute[];
  direct?: boolean;
  details?: { sender: string; venue: string };
}) {
  const t = dictionary(locale);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  async function prepare(contact: Contact) {
    setBusy(contact.id);
    setError('');
    try {
      let result = await inviteSubstitute(call.id, contact);
      if (result.needsConfirmation) {
        if (!window.confirm(t.replaceInvitation)) return;
        result = await inviteSubstitute(call.id, contact, true);
      }
      if (!result.token) return setError(t.inviteFailed);
      const url = new URL(
        `/${locale}/calls/${call.id}?invite=${result.token}`,
        window.location.origin,
      ).href;
      setLinks((previous) => ({ ...previous, [contact.id]: url }));
    } catch {
      setError(t.inviteFailed);
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="invite-panel" id="invite">
      <h2>{direct ? t.privateRequest : t.contactSubstitutes}</h2>
      {direct && !substitutes.length && <p>{t.removedPlayer}</p>}

      {substitutes.map((s) => {
        const url = links[s.id];
        const drafts =
          url &&
          invitationDrafts(
            locale,
            call,
            s,
            url,
            /iPhone|iPad|iPod/.test(navigator.userAgent),
            details,
          );
        return (
          <article className="substitute-row" key={s.id}>
            <div className="player">
              <span className="initials" aria-hidden="true">
                {s.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join('')
                  .toUpperCase()}
              </span>
              <div>
                <strong>{s.name}</strong>
                {s.email && <p>{s.email}</p>}
                {s.phone && (
                  <a className="text-link" href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}>
                    {s.phone}
                  </a>
                )}
              </div>
            </div>
            {drafts ? (
              <div className="invitation-link">
                {drafts.email && (
                  <a className="button small" href={drafts.email}>
                    <Mail />
                    {t.emailInvite}
                  </a>
                )}
                {drafts.sms && (
                  <a
                    className={drafts.email ? 'button secondary small' : 'button small'}
                    href={drafts.sms}
                  >
                    <MessageCircle />
                    SMS
                  </a>
                )}
                <CopyLink path={url} locale={locale} />
              </div>
            ) : (
              <button className="button small" disabled={!!busy} onClick={() => prepare(s)}>
                {busy === s.id ? t.working : t.createInvitation}
              </button>
            )}
          </article>
        );
      })}
      {direct ? null : adding || !substitutes.length ? (
        <form
          className="quick-invite"
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const contact = substituteSchema.safeParse({
              id: crypto.randomUUID(),
              instrument: call.instrument,
              name: fields.get('name'),
              email: fields.get('email'),
            });
            if (!contact.success) return setError(t.required);
            setBusy('add');
            setError('');
            try {
              const result = await saveSubstitute(call.ensemble_id, contact.data);
              if (result.error) return setError(t.genericError);
              setAdding(false);
              await prepare({ ...contact.data, email: contact.data.email?.toLowerCase() ?? null });
            } catch {
              setError(t.genericError);
            } finally {
              setBusy('');
            }
          }}
        >
          <label className="field">
            {t.substituteName}
            <input required name="name" maxLength={100} />
          </label>
          <label className="field">
            {t.email}
            <input required name="email" type="email" maxLength={254} />
          </label>
          <p className="hint">{t.saveContactHint}</p>
          <button className="button small" disabled={!!busy}>
            {busy ? t.working : t.addAndInvite}
          </button>
          {substitutes.length > 0 && (
            <button
              type="button"
              className="text-link"
              disabled={!!busy}
              onClick={() => setAdding(false)}
            >
              {t.cancel}
            </button>
          )}
        </form>
      ) : (
        <button type="button" className="text-link" onClick={() => setAdding(true)}>
          <Plus />
          {t.addPlayer}
        </button>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <p className="hint">{t.privateInviteHint}</p>
      <Link
        className="text-link manage-players"
        href={`/${locale}/ensembles/${call.ensemble_id}?view=substitutes`}
      >
        {t.manageSubstitutes}
      </Link>
    </section>
  );
}
