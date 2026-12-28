import { partLabel } from '@/lib/member-part';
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
  searchParams: Promise<{ ensemble?: string; view?: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const id = z.uuid().safeParse(query.ensemble);
  const fromRoster = query.view === 'members';
  const self =
    `/${locale}/profile` +
    (id.success ? '?ensemble=' + id.data + (fromRoster ? '&view=members' : '') : '');
  const user = await currentUser();
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(self)}`);
  const db = await supabaseServer();
  const [{ data, error }, membership] = await Promise.all([
    db.from('organizer_profiles').select('name,phone,instrument').eq('id', user.id).maybeSingle(),
    db
      .from('ensemble_members')
      .select('ensemble_id,instrument,part_number,ensembles(name)')
      .eq('user_id', user.id)
      .order('joined_at'),
  ]);
  if (membership.error) throw membership.error;
  const member = membership.data.find((row) => row.ensemble_id === id.data);
  if (id.success && !member) notFound();
  if (error) throw error;

  const back =
    `/${locale}/ensembles` +
    (id.success ? '/' + id.data + (fromRoster ? '?view=members' : '') : '');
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
      {!id.success && membership.data.length > 0 && (
        <section className="profile-ensembles">
          <h2>{t.myEnsembles}</h2>
          {membership.data.map((row) => (
            <Link
              className="member-row"
              key={row.ensemble_id}
              href={`/${locale}/profile?ensemble=${row.ensemble_id}`}
            >
              <strong>{row.ensembles.name}</strong>
              <span className="text-link">
                {row.instrument ? partLabel(row.instrument, row.part_number, locale) : t.addPart} →
              </span>
            </Link>
          ))}
        </section>
      )}
      <ProfileForm
        key={id.data || 'private'}
        locale={locale}
        back={back}
        ensemble={
          id.success && member
            ? { id: id.data, name: member.ensembles.name, part: member.part_number }
            : undefined
        }
        profile={{
          name: data?.name || '',
          phone: data?.phone || '',
          instrument: member ? member.instrument || '' : data?.instrument || '',
        }}
      />
    </div>
  );
}
