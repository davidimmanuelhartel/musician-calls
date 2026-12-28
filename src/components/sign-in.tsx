import { dictionary, type Locale } from '@/lib/i18n';
import { LoginForm } from './login-form';

// Supabase publishes enabled providers. Never show a dead sign-in button while
// Google is being configured or when the provider settings are unavailable.
async function googleEnabled() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const result = await fetch(new URL('/auth/v1/settings', url), {
      headers: { apikey: key },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    return result.ok && (await result.json()).external?.google === true;
  } catch {
    return false;
  }
}

export async function SignIn({
  locale,
  next,
  error,
  joining = false,
}: {
  locale: Locale;
  next: string;
  error?: string;
  joining?: boolean;
}) {
  const google = await googleEnabled();
  return (
    <>
      {!joining && !google && <p>{dictionary(locale).loginIntro}</p>}
      <LoginForm
        locale={locale}
        next={next}
        google={google}
        initialError={error === 'linkError' || error === 'googleError' ? error : undefined}
      />
    </>
  );
}
