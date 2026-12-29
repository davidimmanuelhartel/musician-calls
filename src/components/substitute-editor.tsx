'use client';
import { startTransition, useLayoutEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { dictionary, instruments, type Locale } from '@/lib/i18n';
import { type Substitute, substituteSchema } from '@/lib/substitutes';
import { saveSubstitute, removeSubstitute } from '@/app/substitute-actions';

export function SubstituteEditor({
  ensembleId,
  locale,
  original,
  mobile,
  close,
}: {
  ensembleId: string;
  locale: Locale;
  original?: Substitute;
  mobile: boolean;
  close: () => void;
}) {
  const t = dictionary(locale);
  const title = original ? t.editSubstitute + ' · ' + original.name : t.addSubstitute;
  const [id] = useState(() => original?.id || crypto.randomUUID());
  const [values, setValues] = useState({
    name: original?.name || '',
    instrument: original?.instrument || '',
    phone: original?.phone || '',
    email: original?.email || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const sheet = dialog.current;
    if (sheet) {
      sheet.showModal();
      return () => sheet.close();
    }
    const input = nameInput.current;
    input?.focus({ preventScroll: true });
    input?.form?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, []);
  async function submit(remove = false) {
    if (busy) return;
    if (remove && !window.confirm(t.removeSubstituteConfirm)) return;
    if (!remove && !substituteSchema.safeParse({ ...values, id }).success) {
      setError(t.required);
      return;
    }
    // A write invalidates outstanding invitation links, so skip unchanged contacts.
    if (
      !remove &&
      original &&
      values.name.trim() === original.name &&
      values.instrument === original.instrument &&
      values.phone.trim() === original.phone &&
      values.email.trim().toLowerCase() === (original.email || '').toLowerCase()
    ) {
      close();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = remove
        ? await removeSubstitute(ensembleId, id)
        : await saveSubstitute(ensembleId, { ...values, id });
      if (result.error) setError(t.genericError);
      else {
        // Close together with the updated directory from the server action.
        startTransition(close);
        return;
      }
    } catch {
      setError(t.genericError);
    }
    setBusy(false);
  }
  const form = (
    <form
      className="substitute-form"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (!busy) close();
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={busy}>
        <div className="contact-fields">
          <label className="field">
            {t.substituteName} *
            <input
              ref={nameInput}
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

        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        <div className="substitute-actions">
          <p className="hint">{t.contactHint}</p>
          <button type="button" className="button small secondary" onClick={close}>
            {t.cancel}
          </button>
          <button className="button small" type="submit">
            {busy ? t.working : t.saveChanges}
          </button>
          {original && (
            <button
              type="button"
              className="remove-contact"
              aria-label={t.removeSubstitute}
              title={t.removeSubstitute}
              onClick={() => void submit(true)}
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
  if (!mobile) return form;
  return (
    <dialog
      ref={dialog}
      className="contact-sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label={t.closeSheet} disabled={busy} onClick={close}>
          <X size={20} />
        </button>
      </header>
      {form}
    </dialog>
  );
}
