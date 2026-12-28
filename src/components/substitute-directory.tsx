'use client';
import Image from 'next/image';
import { Mail, Phone, Pencil, Music } from 'lucide-react';
import { instrumentArt } from '@/lib/instrument-art';
import { QuickRequest, type RequestVenue } from './quick-request';
import { useState } from 'react';
import { dictionary, instruments, type Locale } from '@/lib/i18n';
import { type Substitute, substituteSchema } from '@/lib/substitutes';
import { saveSubstitute, removeSubstitute } from '@/app/substitute-actions';
export function SubstituteDirectory({
  locale,
  ensemble,
  preferred,
  myInstrument,
  myPart,
  substitutes,
}: {
  locale: Locale;
  ensemble: RequestVenue;
  preferred?: string | null;
  myInstrument?: string | null;
  myPart?: number | null;
  substitutes: Substitute[];
}) {
  const ensembleId = ensemble.id;
  const [sent, setSent] = useState('');
  const [player, setPlayer] = useState<Substitute | null>(null);
  const t = dictionary(locale);
  const [editing, setEditing] = useState<string | null>(null);
  const [values, setValues] = useState({ name: '', instrument: '', phone: '', email: '' });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function remove(id: string) {
    if (!window.confirm(t.removeSubstituteConfirm)) return;
    setBusy(true);
    setError('');
    try {
      const result = await removeSubstitute(ensembleId, id);
      if (result.error) setError(t.genericError);
      else setEditing(null);
    } catch {
      setError(t.genericError);
    } finally {
      setBusy(false);
    }
  }
  function edit(s?: Substitute) {
    setEditing(s?.id || crypto.randomUUID());
    setValues({
      name: s?.name || '',
      instrument: s?.instrument || '',
      phone: s?.phone || '',
      email: s?.email || '',
    });
    setError('');
  }
  const groups = Object.entries(instruments)
    .map(([key, names]) => ({
      key,
      label: names[locale === 'da' ? 1 : 0],
      rows: substitutes.filter((s) => s.instrument === key),
    }))
    .filter((group) => group.rows.length)
    .sort(
      (a, b) =>
        Number(b.key === preferred) - Number(a.key === preferred) ||
        a.label.localeCompare(b.label, locale),
    );
  return (
    <section className="directory">
      {player && (
        <QuickRequest
          player={player}
          initialInstrument={myInstrument || player.instrument}
          initialPart={myPart}
          ensemble={ensemble}
          locale={locale}
          onSent={(date) => {
            setSent(player.name + ' · ' + date);
            setPlayer(null);
          }}
          close={() => setPlayer(null)}
        />
      )}
      <div className="section-head">
        <h2>
          {t.substitutes} ({substitutes.length})
        </h2>
        {!editing && (
          <button
            type="button"
            className={substitutes.length ? 'button secondary small' : 'button small'}
            onClick={() => edit()}
          >
            {t.addSubstitute}
          </button>
        )}
      </div>
      {sent && (
        <div role="status" className="alert success">
          <strong>✓ {t.requestSent}</strong>
          <br />
          {sent}
        </div>
      )}
      {editing && (
        <form
          className="substitute-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            if (!substituteSchema.safeParse({ ...values, id: editing }).success) {
              setError(t.required);
              return;
            }
            setBusy(true);
            try {
              const result = await saveSubstitute(ensembleId, { ...values, id: editing });
              if (result.error) setError(t.genericError);
              else {
                setEditing(null);
              }
            } catch {
              setError(t.genericError);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} style={{ border: 0, padding: 0, minWidth: 0 }}>
            <p className="hint">{t.contactHint}</p>
            <div className="form-grid">
              <label className="field">
                {t.substituteName} *
                <input
                  required
                  maxLength={100}
                  value={values.name}
                  onChange={(e) => setValues({ ...values, name: e.target.value })}
                />
              </label>
              <label className="field">
                {t.instrument} *
                <select
                  required
                  value={values.instrument}
                  onChange={(e) => setValues({ ...values, instrument: e.target.value })}
                >
                  <option value="">{t.chooseInstrument}</option>
                  {Object.entries(instruments).map(([key, names]) => (
                    <option key={key} value={key}>
                      {names[locale === 'da' ? 1 : 0]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t.phone}
                <input
                  type="tel"
                  required={!values.email}
                  maxLength={40}
                  value={values.phone}
                  onChange={(e) => setValues({ ...values, phone: e.target.value })}
                />
              </label>
              <label className="field">
                <span className="field-label">{t.email}</span>
                <input
                  type="email"
                  required={!values.phone}
                  maxLength={254}
                  value={values.email}
                  onChange={(e) => setValues({ ...values, email: e.target.value })}
                />
              </label>
            </div>
            <div className="substitute-actions">
              <button className="button small">{busy ? t.working : t.saveChanges}</button>
              <button
                type="button"
                className="button secondary small"
                onClick={() => {
                  setError('');
                  setEditing(null);
                }}
              >
                {t.cancel}
              </button>
              {substitutes.some((s) => s.id === editing) && (
                <button type="button" className="remove-contact" onClick={() => remove(editing)}>
                  {t.removeSubstitute}
                </button>
              )}
            </div>
          </fieldset>
        </form>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {!editing && !substitutes.length && <p className="hint">{t.noSubstitutes}</p>}
      {!editing &&
        groups.map(({ key, label, rows }) => {
          const art = instrumentArt(key);
          return rows.map((s) => (
            <article className="substitute-row" key={s.id}>
              <span className="player">
                <span className="player-instrument" aria-hidden="true">
                  {art ? <Image src={art} width={36} height={36} alt="" /> : <Music size={19} />}
                </span>
                <span>
                  <strong>{s.name}</strong>
                  <span className="player-part">{label}</span>
                </span>
              </span>
              <div className="player-tools">
                {s.phone && (
                  <a
                    aria-label={t.phone + ' · ' + s.name + ' · ' + s.phone}
                    title={s.phone}
                    href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}
                  >
                    <Phone />
                    <span>{s.phone}</span>
                  </a>
                )}
                {s.email && (
                  <a
                    aria-label={t.email + ' · ' + s.name + ' · ' + s.email}
                    title={s.email}
                    href={`mailto:${s.email}`}
                  >
                    <Mail />
                    <span>{s.email}</span>
                  </a>
                )}
                <button
                  type="button"
                  title={t.editSubstitute}
                  aria-label={t.editSubstitute + ' · ' + s.name}
                  onClick={() => edit(s)}
                >
                  <Pencil />
                </button>
              </div>
              <button
                className="ask-row button small"
                type="button"
                aria-label={t.askPlayer + ' · ' + s.name + ' · ' + label}
                onClick={() => {
                  setSent('');
                  setPlayer(s);
                }}
              >
                {t.askShort}
              </button>
            </article>
          ));
        })}
    </section>
  );
}
