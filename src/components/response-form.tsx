'use client';
import { useState } from 'react';
import { CalendarPlus, Check, X, HelpCircle } from 'lucide-react';
import { dictionary, type Locale, type Dictionary } from '@/lib/i18n';
import type { Answer } from '@/lib/domain';
import { submitResponse } from '@/app/actions';

export function ResponseForm({
  locale,
  callId,
  inviteToken,
  open,
  initialAnswer,
  confirmed,
}: {
  locale: Locale;
  callId: string;
  inviteToken: string;
  open: boolean;
  initialAnswer: Answer | null;
  confirmed: boolean;
}) {
  const t = dictionary(locale);
  const [answer, setAnswer] = useState(initialAnswer);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState<Answer | null>(null);
  const [error, setError] = useState('');
  const options = {
    available: { label: t.yesReply, Icon: Check },
    unavailable: { label: t.noReply, Icon: X },
    maybe: { label: t.maybe, Icon: HelpCircle },
  };
  async function reply(choice: Answer) {
    if (pending || !open) return;
    setError('');
    if (choice === answer) {
      setEditing(false);
      return;
    }
    setPending(choice);
    try {
      const result = await submitResponse(
        { call_id: callId, availability: choice, ...(answer ? { previous: answer } : {}) },
        inviteToken,
        locale,
      );
      if (result.success) {
        setAnswer(choice);
        setEditing(false);
      } else setError(t[result.error as keyof Dictionary] || t.genericError);
    } catch {
      setError(t.genericError);
    } finally {
      setPending(null);
    }
  }
  return (
    <aside className="respond-box">
      {answer && (!editing || !open) ? (
        <>
          <div role="status">
            <h3>
              {t.yourReply} · {options[answer].label}
            </h3>
            <p>
              {confirmed
                ? t.placeConfirmed
                : !open
                  ? t.closedText
                  : answer === 'available'
                    ? t.yesSaved
                    : t.replySaved}
            </p>
          </div>
          {open && (
            <button
              type="button"
              className="button secondary small"
              onClick={() => {
                setEditing(true);
                setError('');
              }}
            >
              {t.editReply}
            </button>
          )}
        </>
      ) : !open ? (
        <h3>{t.closedText}</h3>
      ) : (
        <>
          <h3>{t.respondTitle}</h3>
          <div className="reply-choices" aria-busy={!!pending}>
            {(Object.keys(options) as Answer[]).map((choice) => {
              const { label, Icon } = options[choice];
              return (
                <button
                  key={choice}
                  type="button"
                  disabled={!!pending}
                  className={choice === 'available' ? 'button' : 'button secondary'}
                  onClick={() => reply(choice)}
                >
                  <Icon aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
          <p className="hint" role="status">
            {pending ? t.sending : t.replyHint}
          </p>
          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
        </>
      )}
      {(open || confirmed) && answer !== 'unavailable' && (
        <a
          className="calendar-link"
          href={`/${locale}/calls/${callId}/tutti.ics?invite=${inviteToken}`}
          download="tutti.ics"
        >
          <CalendarPlus size={18} aria-hidden="true" />
          {t.addCalendar}
        </a>
      )}
    </aside>
  );
}
