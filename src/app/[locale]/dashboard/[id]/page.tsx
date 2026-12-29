import { canEmailPlayer } from '@/lib/notify-reply';
import { CallTicket } from '@/components/call-ticket';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { dictionary, isLocale } from '@/lib/i18n';
import { currentUser } from '@/lib/supabase/server';
import { getCall, getResponses, getEnsemble, getSubstitutes, requestSender } from '@/lib/data';
import { callStatus } from '@/lib/domain';
import { InviteSubstitutes } from '@/components/invite-substitutes';
import {
  ConfirmationProvider,
  ConfirmationDraft,
  SelectMusician,
} from '@/components/select-musician';
export default async function Manage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const user = await currentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/dashboard/${id}`);
  const call = await getCall(id);
  if (!call || !(await getEnsemble(call.ensemble_id))) notFound();
  const t = dictionary(locale);
  const [responses, substitutes, sender] = await Promise.all([
    getResponses([id]),
    getSubstitutes(call.ensemble_id, call.instrument, call.direct_recipient),
    call.direct_recipient ? requestSender(id) : undefined,
  ]);
  const status = callStatus(call);
  const selected = responses.find((r) => r.selected);
  function matchingEmail(r: (typeof responses)[number]) {
    return substitutes.some((s) => s.id === r.substitute_id && s.email === r.email)
      ? r.email
      : null;
  }
  const recipient = selected && !selected.confirmation_sent_at && matchingEmail(selected);
  const groups = [
    { key: 'selected', label: t.selected, rows: responses.filter((r) => r.selected) },
    {
      key: 'available',
      label: t.availableLabel,
      rows: responses.filter((r) => !r.selected && r.availability === 'available'),
    },
    {
      key: 'maybe',
      label: t.maybeLabel,
      rows: responses.filter((r) => !r.selected && r.availability === 'maybe'),
    },
    {
      key: 'unavailable',
      label: t.declinedLabel,
      rows: responses.filter((r) => !r.selected && r.availability === 'unavailable'),
    },
  ];
  return (
    <ConfirmationProvider key={id}>
      <div className="page">
        <Link className="back" href={`/${locale}/ensembles/${call.ensemble_id}?view=requests`}>
          <ArrowLeft />
          {t.ensembleBack}
        </Link>
        <div className="detail-layout request-dashboard">
          <div>
            <CallTicket call={call} locale={locale} />
            <Link className="text-link view-details" href={`/${locale}/calls/${id}`}>
              {t.publicPage}
              <ArrowUpRight />
            </Link>
          </div>
          <div className="call-actions">
            {status === 'filled' &&
              selected &&
              (selected.confirmation_sent_at ? (
                <div role="status" className="alert success">
                  {t.confirmationSent}
                </div>
              ) : (
                <div role="status" className="alert">
                  {t.confirmationManual}
                  {recipient && (
                    <div style={{ marginTop: 12 }}>
                      <ConfirmationDraft
                        responseId={selected.id}
                        recipient={recipient}
                        locale={locale}
                        call={{ ...call, end_at: call.end_at ?? null }}
                      />
                    </div>
                  )}
                </div>
              ))}
            {status === 'open' && (!call.direct_recipient || !responses.length) && (
              <InviteSubstitutes
                locale={locale}
                call={{
                  id,
                  ensemble_id: call.ensemble_id,
                  ensemble_name: call.ensemble_name,
                  position: call.position,
                  instrument: call.instrument,
                  call_at: call.call_at,
                  end_at: call.end_at,
                }}
                direct={!!call.direct_recipient}
                details={sender ? { sender, venue: call.venue } : undefined}
                substitutes={
                  call.direct_recipient
                    ? substitutes.filter((s) => s.id === call.direct_recipient)
                    : substitutes
                }
              />
            )}
            <section className="responses">
              <h2 style={{ fontSize: 28 }}>
                {t.responses} ({responses.length})
              </h2>
              {!responses.length && (
                <div className="empty">
                  <h3>{t.noResponses}</h3>
                  <p>{t.noResponsesText}</p>
                </div>
              )}
              {groups
                .filter((g) => g.rows.length)
                .map((group) => (
                  <section key={group.key} style={{ marginTop: 30 }}>
                    <p className="eyebrow">
                      {group.label} ({group.rows.length})
                    </p>
                    {group.rows.map((r) => (
                      <article className="response-card" key={r.id}>
                        <div className="response-head">
                          <h3>{r.name}</h3>
                          <span className={`badge ${group.key}`}>{group.label}</span>
                        </div>
                        <div className="contact-links">
                          {r.email && <a href={`mailto:${r.email}`}>{r.email}</a>}
                          {r.phone && (
                            <a href={`tel:${r.phone.replace(/[^+\d]/g, '')}`}>{r.phone}</a>
                          )}
                        </div>
                        {r.message && <blockquote>{r.message}</blockquote>}
                        {status === 'open' && r.availability === 'available' && r.substitute_id && (
                          <SelectMusician
                            locale={locale}
                            callId={id}
                            responseId={r.id}
                            name={r.name}
                            hasEmail={!!matchingEmail(r)}
                            automatic={canEmailPlayer(matchingEmail(r))}
                          />
                        )}
                      </article>
                    ))}
                  </section>
                ))}
            </section>
          </div>
        </div>
      </div>
    </ConfirmationProvider>
  );
}
