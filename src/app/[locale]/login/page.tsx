import { notFound, redirect } from 'next/navigation';
import { dictionary, isLocale } from '@/lib/i18n';
import { safeNext } from '@/lib/domain';
import { currentUser } from '@/lib/supabase/server';
import { SignIn } from '@/components/sign-in';
export default async function Login({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const p = await searchParams;
  const next = safeNext(p.next || null, locale);
  if (await currentUser()) redirect(next);
  const t = dictionary(locale);
  return (
    <div className="login">
      <p className="eyebrow">{t.privateEnsemble}</p>
      <h1>{t.loginTitle}</h1>
      <SignIn locale={locale} next={next} error={p.error} />
    </div>
  );
}
