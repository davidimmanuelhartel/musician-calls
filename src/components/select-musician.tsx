'use client';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { dictionary, type Dictionary, type Locale } from '@/lib/i18n';
import { selectMusician } from '@/app/actions';
import { defaultConfirmationMessage, invitationMessageLimit } from '@/lib/invitation';
import { confirmationEmail } from '@/lib/reply-email';

// Retain the submitted note for the manual draft across the selection refresh only.
type Note = { responseId: string; message: string };
const DraftContext = createContext<{ note?: Note; remember: (note: Note) => void } | null>(null);
export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [note, remember] = useState<Note>();
  return <DraftContext.Provider value={{ note, remember }}>{children}</DraftContext.Provider>;
}

export function ConfirmationDraft({
  responseId,
  recipient,
  call,
  locale,
}: {
  responseId: string;
  recipient: string;
  call: Parameters<typeof confirmationEmail>[0];
  locale: Locale;
}) {
  const note = useContext(DraftContext)?.note;
  const draft = confirmationEmail(
    call,
    locale,
    note?.responseId === responseId ? note.message : '',
  );
  return (
    <a
      className="button small"
      href={`mailto:${encodeURIComponent(recipient).replace('%40', '@')}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.text)}`}
    >
      {dictionary(locale).openDraft}
    </a>
  );
}

export function SelectMusician({
  locale,
  callId,
  responseId,
  name,
  automatic,
  hasEmail,
}: {
  locale: Locale;
  callId: string;
  responseId: string;
  name: string;
  automatic: boolean;
  hasEmail: boolean;
}) {
  const t = dictionary(locale);
  const draft = useContext(DraftContext);
  const field = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  return (
    <>
      <button
        className="button small"
        onClick={() => {
          setError('');
          dialog.current?.showModal();
        }}
      >
        {t.select}
      </button>
      <dialog ref={dialog} aria-labelledby={`select-${responseId}`}>
        <h2 id={`select-${responseId}`}>{t.confirmTitle}</h2>
        <strong>{name}</strong>
        <p>{automatic ? t.confirmText : t.confirmManual}</p>
        {hasEmail && (
          <label className="field confirmation-note">
            <span>
              {t.confirmationNote} <small>({t.optional})</small>
            </span>
            <textarea
              ref={field}
              rows={3}
              disabled={busy}
              maxLength={invitationMessageLimit}
              defaultValue={defaultConfirmationMessage(name, locale)}
            />
            <small>{t.confirmationHint}</small>
          </label>
        )}
        {error && (
          <div className="alert" role="alert">
            {t[error as keyof Dictionary] || t.genericError}
          </div>
        )}
        <div className="dialog-actions">
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            {t.cancel}
          </button>
          <button
            className="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const message = field.current?.value ?? '';
                draft?.remember({ responseId, message });
                const result = await selectMusician(callId, responseId, locale, message);
                if (result.error) setError(result.error);
                else {
                  dialog.current?.close();
                  router.refresh();
                }
              } catch {
                setError('genericError');
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t.working : t.confirm}
          </button>
        </div>
      </dialog>
    </>
  );
}
