import { type NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { isLocale } from '@/lib/i18n';
import { authOrigin } from '@/lib/auth-origin';
import { safeNext } from '@/lib/domain';
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const raw = p.get('locale') ?? 'en';
  const locale = isLocale(raw) ? raw : 'en';
  const db = await supabaseServer();
  const token = p.get('token_hash');
  const code = p.get('code');
  const result = token
    ? await db.auth.verifyOtp({ token_hash: token, type: 'email' })
    : code
      ? await db.auth.exchangeCodeForSession(code)
      : { error: true };
  const next = safeNext(p.get('next'), locale);
  const url = new URL(
    result.error ? `/${locale}/login` : next,
    authOrigin('https://' + request.headers.get('host'), process.env.APP_URL || request.url),
  );
  if (result.error) {
    // A sign-in retry must still lead back to the original ensemble invitation.
    url.searchParams.set('error', p.get('provider') === 'google' ? 'googleError' : 'linkError');
    url.searchParams.set('next', next);
  }
  return NextResponse.redirect(url, {
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
