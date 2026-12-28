'use client';
import { useState } from 'react';
import { ArrowRight, Mail } from 'lucide-react';
import { dictionary, type Dictionary, type Locale } from '@/lib/i18n';
import { sendMagicLink } from '@/app/actions';
import { supabaseBrowser } from '@/lib/supabase/client';

export function LoginForm({
  locale,
  next,
  initialError,
  google,
}: {
  locale: Locale;
  next: string;
  initialError?: string;
  google: boolean;
}) {
  const t = dictionary(locale);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(initialError || '');
  async function continueWithGoogle() {
    setBusy(true);
    setError('');
    setSent(false);
    try {
      const callback = new URL('/auth/confirm', window.location.origin);
      callback.searchParams.set('locale', locale);
      callback.searchParams.set('next', next);
      callback.searchParams.set('provider', 'google');
      const result = await supabaseBrowser().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: callback.href },
      });
      if (result.error) setError('googleError');
    } catch {
      setError('googleError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {google && (
        <button
          className="button google-signin"
          type="button"
          disabled={busy}
          onClick={continueWithGoogle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.99.66-2.25 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.17v2.84A11 11 0 0 0 12 23Z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.11a6.62 6.62 0 0 1 0-4.22V7.05H2.17a11 11 0 0 0 0 9.9z"
            />
            <path
              fill="#EA4335"
              d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.83 6.05l3.67 2.84C6.71 7.29 9.14 5.36 12 5.36Z"
            />
          </svg>
          {t.continueGoogle}
        </button>
      )}
      {error && (
        <div className="alert" role="alert">
          {t[error as keyof Dictionary] || t.genericError}
        </div>
      )}
      <details className="email-signin" open={!google || initialError === 'linkError'}>
        <summary hidden={!google}>{t.useEmail}</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            setSent(false);
            try {
              const result = await sendMagicLink(locale, email, next);
              if (result.error) setError(result.error);
              else setSent(true);
            } catch {
              setError('genericError');
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            {t.email} *
            <input
              type="email"
              name="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              disabled={busy}
              onChange={(e) => {
                setSent(false);
                setError('');
                setEmail(e.target.value);
              }}
            />
          </label>
          <button className="button" disabled={busy}>
            {busy ? t.sending : t.sendLink}
            <ArrowRight />
          </button>
          {sent && (
            <div className="alert success" role="status">
              <Mail size={18} />
              <strong>{t.checkEmail}</strong>
              <br />
              {t.checkEmailText}
            </div>
          )}
        </form>
      </details>
    </>
  );
}
