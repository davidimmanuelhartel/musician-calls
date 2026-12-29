import { partLabel } from '@/lib/member-part';
import { z } from 'zod';
import { EnsembleTabs } from '@/components/ensemble-tabs';
import { ScheduleButton } from '@/components/rehearsal-schedule';
import { regularLabel } from '@/lib/rehearsals';
import Image from 'next/image';
import Link from 'next/link';
import { SubstituteDirectory } from '@/components/substitute-directory';
import { readSeating, chairLabel, ensembleTypes, type EnsembleType } from '@/lib/seating';
import { notFound, redirect } from 'next/navigation';
import { UserRound, ArrowUpRight, ArrowLeft, LockKeyhole, Pencil } from 'lucide-react';
import { dictionary, isLocale, callPart } from '@/lib/i18n';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { getEnsemble, ensembleCalls, getRoster, getSubstitutes } from '@/lib/data';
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
  const tab =
    view === 'requests' || view === 'members' || view === 'settings' ? view : 'substitutes';
  const base = `/${locale}/ensembles/${id}`;
  const user = await currentUser();
  if (!user)
    redirect(
      `/${locale}/login?next=${encodeURIComponent(tab === 'substitutes' ? base : base + '?view=' + tab)}`,
    );
  if (!z.uuid().safeParse(id).success) notFound();
  // These reads all use the signed-in member's session. RLS and ensemble_roster
  // check membership independently, and no panel renders without the ensemble.
  const db = await supabaseServer();
  const [ensemble, { data: profile }, substitutes, calls, members] = await Promise.all([
    getEnsemble(id),
    db.from('organizer_profiles').select('instrument').eq('id', user.id).maybeSingle(),
    getSubstitutes(id),
    ensembleCalls(id),
    getRoster(id),
  ]);
  if (!ensemble) notFound();
  const t = dictionary(locale);
  const me = members.find((member) => member.user_id === user.id);
  const preferred = me?.instrument || profile?.instrument;
  const owner = ensemble.owner_id === user.id;
  const names = new Map(substitutes.map((s) => [s.id, s.name]));
  const { upcoming, past, now } = splitCalls(calls);
  const chairs = readSeating(ensemble.seating);
  const links = {
    substitutes: t.substitutes,
    requests: t.requests,
    members: t.members,
    settings: t.settingsTab,
  };
  const renderCall = (call: (typeof calls)[number]) => {
    const rows = call.responses;
    const status = callStatus(call, now);
    return (
      <Link
        className="dashboard-row request-row"
        key={call.id}
        href={`/${locale}/dashboard/${call.id}`}
      >
        <div className="request-summary">
          <div className="request-person">
            <h3>
              {call.direct_recipient
                ? names.get(call.direct_recipient) || t.removedPlayer
                : callPart(call, locale)}
            </h3>
            {call.direct_recipient && <span>{callPart(call, locale)}</span>}
          </div>
          <p>
            {dateLabel(call.call_at, locale)} · {timeRange(call, locale)}
          </p>
          {!!rows.length && !(call.direct_recipient && status === 'filled') && (
            <p>
              <strong>
                {(['available', 'maybe', 'unavailable'] as const)
                  .map((choice) => {
                    const count = rows.filter((r) => r.availability === choice).length;
                    const label =
                      choice === 'available'
                        ? t.availableLabel
                        : choice === 'maybe'
                          ? t.maybeLabel
                          : t.declinedLabel;
                    return count
                      ? call.direct_recipient
                        ? label
                        : `${count} ${label.toLowerCase()}`
                      : null;
                  })
                  .filter(Boolean)
                  .join(' · ')}
              </strong>
            </p>
          )}
        </div>
        <div className="dashboard-actions">
          <span className={`badge ${status}`}>{t[status]}</span>
          <span className="button secondary small">
            {t.viewResponses}
            <ArrowUpRight />
          </span>
        </div>
      </Link>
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
            {(!owner || !ensemble.rehearsal_days.length) &&
              ensemble.rehearsal_start &&
              ' · ' + regularLabel(ensemble, locale)}
          </p>
          {owner && (
            <ScheduleButton
              locale={locale}
              schedule={{
                rehearsal_days: ensemble.rehearsal_days,
                rehearsal_interval: ensemble.rehearsal_interval,
                rehearsal_from: ensemble.rehearsal_from,
                rehearsal_start: ensemble.rehearsal_start,
                rehearsal_end: ensemble.rehearsal_end,
              }}
              id={id}
            />
          )}
        </div>
        <Link className="profile-link" href={`/${locale}/profile?ensemble=${id}`}>
          <UserRound size={18} />
          {t.myProfile}
          {me?.instrument && <span> · {partLabel(me.instrument, me.part_number, locale)}</span>}
        </Link>
      </div>
      <EnsembleTabs
        key={base}
        base={base}
        name={ensemble.name}
        labels={links}
        panels={{
          requests: (
            <>
              {upcoming.length ? (
                upcoming.map(renderCall)
              ) : (
                <section className="ensemble-empty">
                  <div>
                    <h2>{t.noRequests}</h2>
                    <Link className="text-link" href={base}>
                      {t.startFromList} →
                    </Link>
                  </div>
                  <Image src="/art/drum.svg" width={210} height={210} alt="" />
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
          ),
          substitutes: (
            <div id="substitutes">
              <SubstituteDirectory
                locale={locale}
                ensemble={{
                  id,
                  name: ensemble.name,
                  venue: ensemble.venue,
                  rehearsal_days: ensemble.rehearsal_days,
                  rehearsal_interval: ensemble.rehearsal_interval,
                  rehearsal_from: ensemble.rehearsal_from,
                  rehearsal_start: ensemble.rehearsal_start,
                  rehearsal_end: ensemble.rehearsal_end,
                }}
                myInstrument={me?.instrument}
                myPart={me?.part_number}
                preferred={preferred}
                substitutes={substitutes}
              />
            </div>
          ),
          members: (
            <section className="member-list">
              <h2>
                {t.members} ({members.length})
              </h2>
              {owner && (
                <InviteMembers
                  key={members.map((member) => member.user_id).join(':')}
                  locale={locale}
                  ensembleId={id}
                />
              )}
              <div>
                {members.map((member) => (
                  <div className="member-row" key={member.user_id}>
                    <div className="member-name">
                      <strong>{member.name}</strong>
                      {member.instrument && (
                        <span>{partLabel(member.instrument, member.part_number, locale)}</span>
                      )}
                      {member.user_id === ensemble.owner_id && <small>{t.owner}</small>}
                    </div>
                    {member.user_id === user.id && (
                      <Link
                        className="member-action"
                        title={member.instrument ? t.editPart : t.addPart}
                        href={`/${locale}/profile?ensemble=${id}&view=members`}
                      >
                        <Pencil size={16} aria-hidden="true" />
                        <span className={member.instrument ? 'sr-only' : undefined}>
                          {member.instrument ? t.editPart : t.addPart}
                        </span>
                      </Link>
                    )}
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
              </div>
            </section>
          ),
          settings: (
            <>
              <section className="form-panel">
                <h2>{t.sharedDefaults}</h2>
                <div className="saved-defaults">
                  <strong>{ensemble.venue}</strong>
                  {ensemble.rehearsal_start && (
                    <span>
                      {t.rehearsal} · {regularLabel(ensemble, locale)}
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
                <p>
                  {ensembleTypes[ensemble.ensemble_type as EnsembleType][locale === 'da' ? 1 : 0]}
                </p>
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
          ),
        }}
      />
    </div>
  );
}
