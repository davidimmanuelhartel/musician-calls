import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { notFound, redirect } from 'next/navigation';
import { dictionary, isLocale } from '@/lib/i18n';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { ProfileForm } from '@/components/profile-form';
import { z } from 'zod';
export default async function Profile({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ensemble?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await currentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/profile`);
  const db = await supabaseServer();
  const { data, error } = await db
    .from('organizer_profiles')
    .select('name,phone,instrument')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  const id = z.uuid().safeParse((await searchParams).ensemble);
  const back = `/${locale}/ensembles` + (id.success ? '/' + id.data : '');
  const t = dictionary(locale);
  return (
    <div className="page musician-profile">
      <Link className="back" href={back}>
        <ArrowLeft />
        {id.success ? t.ensembleBack : t.returnEnsembles}
      </Link>
      <div className="page-title">
        <h1>{t.myProfile}</h1>
        <p>{user.email}</p>
      </div>
      <ProfileForm
        locale={locale}
        back={back}
        profile={{
          name: data?.name || '',
          phone: data?.phone || '',
          instrument: data?.instrument || '',
        }}
      />
    </div>
  );
}
