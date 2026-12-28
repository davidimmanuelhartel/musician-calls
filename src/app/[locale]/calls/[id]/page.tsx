import { CallTicket } from '@/components/call-ticket';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  Music2,
  MapPin,
  Banknote,
  FileText,
  ArrowUpRight,
} from 'lucide-react';
import { dictionary, isLocale, instrumentName } from '@/lib/i18n';
import { getSubstitutes, requestSender } from '@/lib/data';
import { callAccess, privateAttachments } from '@/lib/call-access';
import { InviteSubstitutes } from '@/components/invite-substitutes';
import { callStatus, dateLabel, timeLabel, timeRange, feeLabel } from '@/lib/domain';
import { ResponseForm } from '@/components/response-form';
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };
export default async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ published?: string; invite?: string }>;
}) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const access = await callAccess(id, query.invite);
  if (!access) notFound();
  const { call, member: own, answer } = access;
  const attachments = await privateAttachments(id, locale, own ? undefined : query.invite);
  const substitutes = own
    ? await getSubstitutes(call.ensemble_id, call.instrument, call.direct_recipient)
    : [];
  const t = dictionary(locale);
  const status = callStatus(call);
  const sender = call.direct_recipient ? await requestSender(id) : undefined;
  return (
    <div className="page">
      <Link
        className="back"
        href={own ? `/${locale}/ensembles/${call.ensemble_id}?view=requests` : `/${locale}`}
      >
        <ArrowLeft />
        {own ? t.backToCalls : t.back}
      </Link>
      {own && query.published === '1' && (
        <div className="alert success notice-row">
          <div>
            <strong>{t.published} ✓</strong>
            {status === 'open' && (
              <a className="text-link" href="#invite">
                {t.contactSubstitutes} ↓
              </a>
            )}
          </div>
        </div>
      )}
      <div className={own ? 'detail-layout' : 'detail-layout guest-invite'}>
        <CallTicket call={call} locale={locale} />
        <div className="call-actions">
          {sender && !own && (
            <p className="eyebrow">
              {t.requestFrom} {sender}
            </p>
          )}
          {own ? (
            status === 'open' ? (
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
            ) : (
              <p>{t.closedText}</p>
            )
          ) : (
            <ResponseForm
              locale={locale}
              callId={id}
              open={status === 'open'}
              inviteToken={query.invite!}
              initialAnswer={answer}
              confirmed={'confirmed' in access && !!access.confirmed}
            />
          )}
          {own && (
            <Link className="button secondary" href={`/${locale}/dashboard/${id}`}>
              {t.viewResponses}
              <ArrowUpRight />
            </Link>
          )}
        </div>
        <section className="call-info">
          <h2>{call.direct_recipient ? t.privateRequest : t.callDetails}</h2>
          <p>{instrumentName(call.instrument, locale)}</p>
          <div className="facts">
            <div className="fact">
              <CalendarDays />
              <div>
                <small>{t.date}</small>
                <strong>{dateLabel(call.call_at, locale)}</strong>
              </div>
            </div>
            <div className="fact">
              <Clock3 />
              <div>
                <small>{t.callTime}</small>
                <strong>{timeRange(call, locale)}</strong>
              </div>
            </div>
            {call.performance_at && (
              <div className="fact">
                <Music2 />
                <div>
                  <small>{t.performance}</small>
                  <strong>{timeLabel(call.performance_at, locale)}</strong>
                </div>
              </div>
            )}
            <div className="fact">
              <MapPin />
              <div>
                <small>{t.venue}</small>
                <strong>{call.venue}</strong>
                {call.address && <p className="hint">{call.address}</p>}
              </div>
            </div>
            {!call.direct_recipient && (
              <div className="fact">
                <Banknote />
                <div>
                  <small>{t.compensation}</small>
                  <strong>{feeLabel(call, locale)}</strong>
                </div>
              </div>
            )}
          </div>
          <p className="hint">{t.timezone}</p>
          {call.repertoire && (
            <section className="content-section">
              <h2>{t.repertoire}</h2>
              <p className="prose">{call.repertoire}</p>
            </section>
          )}
          {call.description && (
            <section className="content-section">
              <h2>{t.information}</h2>
              <p className="prose">{call.description}</p>
            </section>
          )}
          {attachments.length > 0 && (
            <section className="content-section">
              <h2>{t.attachments}</h2>
              <div className="file-list">
                {attachments.map((file) => (
                  <a
                    key={file.id}
                    className="file-row"
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="file-name">
                      <FileText />
                      {file.filename}
                    </span>
                    <ArrowUpRight />
                  </a>
                ))}
              </div>
            </section>
          )}
        </section>
      </div>
    </div>
  );
}
