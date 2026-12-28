import Image from 'next/image';
import { type Call, callStatus, dateLabel, timeRange } from '@/lib/domain';
import { dictionary, instrumentName, type Locale } from '@/lib/i18n';

const artwork: Record<string, string> = {
  trombone: '/art/trombone.png',
  bass_trombone: '/art/trombone.png',
};

export function CallTicket({ call, locale }: { call: Call; locale: Locale }) {
  const t = dictionary(locale);
  const status = callStatus(call);
  return (
    <Ticket
      title={call.position?.trim() || instrumentName(call.instrument, locale)}
      instrument={call.instrument}
      ensemble={call.ensemble_name}
      venue={call.venue}
      label={
        status === 'open' ? (call.direct_recipient ? t.privateRequest : t.privateCall) : t[status]
      }
      when={
        <time dateTime={call.call_at}>
          {dateLabel(call.call_at, locale)} · {timeRange(call, locale)}
        </time>
      }
    />
  );
}

export function Ticket({
  title,
  instrument,
  ensemble,
  venue,
  label,
  when,
  preview = false,
}: {
  title: string;
  instrument: string;
  ensemble: string;
  venue: string;
  label: string;
  when: React.ReactNode;
  preview?: boolean;
}) {
  const Heading = preview ? 'h2' : 'h1';
  const art = artwork[instrument];
  const [first, ...rest] = title.split(/\s+/);
  const split = first.length <= 4 && rest.length > 0;
  const longest = Math.max(...title.split(/\s+/).map((word) => word.length));
  const size = Math.max(6, Math.min(title.length > 24 ? 8 : 14, 122 / longest));
  return (
    <article className="ticket">
      <div className="ticket-face">
        {art ? (
          <Image
            className="ticket-art"
            src={art}
            width={600}
            height={600}
            sizes="(max-width:760px) 45vw, 300px"
            alt=""
            loading="eager"
          />
        ) : (
          <span className="record" aria-hidden="true" />
        )}
        <div className="ticket-label">{label}</div>
        <Heading className={split ? 'split' : ''} style={{ fontSize: `${size}cqi` }}>
          {split ? (
            <>
              <span>{first}</span> {rest.join(' ')}
            </>
          ) : (
            title
          )}
        </Heading>
        <p>{ensemble}</p>
      </div>
      <div className="ticket-stub">
        <div>
          <div className="ticket-time">{when}</div>
          <div>{venue}</div>
        </div>
        <span className="barcode" aria-hidden="true" />
      </div>
    </article>
  );
}
