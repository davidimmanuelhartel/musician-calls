import Image from 'next/image';
import Link from 'next/link';
import { SubstituteDirectory } from '@/components/substitute-directory';
import { readSeating, chairLabel, ensembleTypes, type EnsembleType } from '@/lib/seating';
import { notFound, redirect } from 'next/navigation';
import { Plus, ArrowUpRight, ArrowLeft, LockKeyhole } from 'lucide-react';
import { dictionary, isLocale, instrumentName } from '@/lib/i18n';
import { currentUser } from '@/lib/supabase/server';
import { getEnsemble, ensembleCalls, getResponses, getRoster, getSubstitutes } from '@/lib/data';
import { splitCalls, callStatus, dateLabel, timeRange } from '@/lib/domain';
import { InviteMembers, RemoveMember } from '@/components/ensemble-access';
export const metadata = { robots: { index: false, follow: false } };
export default async function EnsemblePage({
  params,
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const { view } = await searchParams;
  const tab = view === 'substitutes' || view === 'members' || view === 'settings' ? view : 'calls';
  const base = `/${locale}/ensembles/${id}`;
  const user = await currentUser();
  if (!user)
    redirect(
      `/${locale}/login?next=${encodeURIComponent(tab === 'calls' ? base : base + '?view=' + tab)}`,
    );
  const ensemble = await getEnsemble(id);
  if (!ensemble) notFound();
  const t = dictionary(locale);
  const owner = ensemble.owner_id === user.id;

  const calls = tab === 'calls' ? await ensembleCalls(id) : [];
  const members = tab === 'members' ? await getRoster(id) : [];
  const substitutes = tab === 'substitutes' ? await getSubstitutes(id) : [];
  const responses = await getResponses(calls.map((c) => c.id));
  const { upcoming, past, now } = splitCalls(calls);
  const chairs = readSeating(ensemble.seating);
  const links = {
    calls: t.callsTab,
    substitutes: t.substitutes,
    members: t.members,
    settings: t.settingsTab,
  };
  const renderCall = (call: (typeof calls)[number]) => {
    const rows = responses.filter((r) => r.call_id === call.id);
    return (
      <article className="dashboard-row" key={call.id}>
        <div>
          <h3>{call.position || instrumentName(call.instrument, locale)}</h3>
          <p>
            {dateLabel(call.call_at, locale)} · {timeRange(call, locale)}
          </p>
          {!!rows.length && (
            <p>
              {rows.filter((r) => r.availability === 'available').length}{' '}
              {t.availableLabel.toLowerCase()} ·{' '}
              {rows.filter((r) => r.availability === 'maybe').length} {t.maybeLabel.toLowerCase()}
            </p>
          )}
        </div>
        <div className="dashboard-actions">
          <span className={`badge ${callStatus(call, now)}`}>{t[callStatus(call, now)]}</span>
          <Link className="button secondary small" href={`/${locale}/dashboard/${call.id}`}>
            {t.viewResponses}
            <ArrowUpRight />
          </Link>
        </div>
      </article>
    );
  };
  return (
    <div className="page ensemble-home">
      <Link className="back" href={`/${locale}/ensembles`}>
        <ArrowLeft />
        {t.returnEnsembles}
      </Link>
      <div className="section-head">
        <div className="page-title" style={{ marginBottom: 0 }}>
          <p className="eyebrow">
            <LockKeyhole size={13} style={{ display: 'inline', marginRight: 8 }} />
            {t.privateEnsemble}
          </p>
          <h1>{ensemble.name}</h1>

          <p>
            {ensemble.venue}
            {ensemble.rehearsal_start && ensemble.rehearsal_end && (
              <>
                {' '}
                ·{' '}
                <span>
                  {ensemble.rehearsal_start.slice(0, 5)}–{ensemble.rehearsal_end.slice(0, 5)}
                </span>
              </>
            )}
          </p>
        </div>
        <Link className="button" href={`/${locale}/calls/new?ensemble=${id}`}>
          <Plus />
          {t.findSub}
        </Link>
      </div>
      <nav className="ensemble-nav" aria-label={ensemble.name}>
        {Object.entries(links).map(([key, title]) => (
          <Link
            key={key}
            href={key === 'calls' ? base : base + '?view=' + key}
            aria-current={tab === key ? 'page' : undefined}
          >
            {title}
          </Link>
        ))}
      </nav>
      {tab === 'calls' && (
        <>
          {upcoming.length ? (
            upcoming.map(renderCall)
          ) : (
            <section className="ensemble-empty">
              <div>
                <h2>{past.length ? t.caughtUp : t.noEnsembleCalls}</h2>
                <p>{t.noEnsembleCallsText}</p>
              </div>
              <Image src="/art/trio.png" width={210} height={210} alt="" />
            </section>
          )}
          {!!past.length && (
            <details className="history">
              <summary>
                {t.pastCalls} ({past.length})
              </summary>
              {past.map(renderCall)}
            </details>
          )}
        </>
      )}
      {tab === 'substitutes' && (
        <div id="substitutes">
          <SubstituteDirectory locale={locale} ensembleId={id} substitutes={substitutes} />
        </div>
      )}
      {tab === 'members' && (
        <>
          {owner && (
            <InviteMembers
              key={members.map((member) => member.user_id).join(':')}
              locale={locale}
              ensembleId={id}
            />
          )}
          <section className="form-panel">
            <h2>
              {t.members} ({members.length})
            </h2>
            {members.map((member) => (
              <div className="member-row" key={member.user_id}>
                <div>
                  <strong>{member.name}</strong>
                  <p className="hint">
                    {member.user_id === ensemble.owner_id ? t.owner : t.member}
                  </p>
                </div>
                {owner && member.user_id !== user.id && (
                  <RemoveMember
                    locale={locale}
                    ensembleId={id}
                    memberId={member.user_id}
                    name={member.name}
                  />
                )}
              </div>
            ))}
          </section>
        </>
      )}
      {tab === 'settings' && (
        <>
          <section className="form-panel">
            <h2>{t.sharedDefaults}</h2>
            <div className="saved-defaults">
              <strong>{ensemble.venue}</strong>
              {ensemble.rehearsal_start && (
                <span>
                  {t.rehearsal} · {ensemble.rehearsal_start.slice(0, 5)}–
                  {ensemble.rehearsal_end?.slice(0, 5)}
                </span>
              )}
              {ensemble.address && <span>{ensemble.address}</span>}
            </div>
            {owner ? (
              <Link
                className="button secondary small"
                style={{ marginTop: 16 }}
                href={`/${locale}/ensembles/${id}/edit`}
              >
                {t.editEnsemble}
              </Link>
            ) : (
              <p className="hint">{t.memberDefaults}</p>
            )}
          </section>

          <details className="form-panel history">
            <summary>
              {t.seating} ({chairs.length})
            </summary>
            <p>{ensembleTypes[ensemble.ensemble_type as EnsembleType][locale === 'da' ? 1 : 0]}</p>
            {chairs.length ? (
              <ul>
                {chairs.map((chair, index) => (
                  <li key={index}>{chairLabel(chair, locale)}</li>
                ))}
              </ul>
            ) : (
              <p>{t.noSeating}</p>
            )}
          </details>
        </>
      )}
    </div>
  );
}
