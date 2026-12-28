import { TIMEZONE, dateLabel, timeRange, type Answer } from './domain';
import { dictionary, callPart, type Locale } from './i18n';
import type { Database } from './database.types';

type RequestDetails = Pick<
  Database['public']['Tables']['calls']['Row'],
  'id' | 'ensemble_name' | 'instrument' | 'position' | 'call_at' | 'end_at'
>;

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export function replyEmail(
  call: RequestDetails,
  name: string,
  answer: Answer,
  previous: Answer | undefined,
  locale: Locale,
  origin: string,
) {
  const t = dictionary(locale);
  const labels = { available: t.yesReply, unavailable: t.noReply, maybe: t.maybe };

  const part = clean(callPart(call, locale));
  const when = dateLabel(call.call_at, locale);
  const status = previous ? labels[previous] + ' → ' + labels[answer] : labels[answer];
  const da = locale === 'da';
  const player = clean(name);
  const ensemble = clean(call.ensemble_name);

  const subject = `${player} · ${status} · ${part} · ${when}`;
  const link = new URL('/' + locale + '/dashboard/' + call.id, origin).href;
  const phrases = da
    ? { available: 'kan spille.', unavailable: 'kan ikke spille.', maybe: 'kan måske spille.' }
    : { available: 'can play.', unavailable: 'can’t play.', maybe: 'might be able to play.' };
  const headline = player + ' ' + phrases[answer];
  const change = previous
    ? (da ? 'Tidligere svar' : 'Previous reply') + ' · ' + labels[previous]
    : '';
  const hint =
    answer === 'available'
      ? da
        ? 'Bekræft pladsen i Tutti.'
        : 'Confirm the player in Tutti.'
      : '';
  const action = da ? 'Se forespørgsel' : 'View request';
  const text = [
    headline,
    change,
    '',
    part,
    ensemble,
    when,
    timeRange(call, locale),
    '',
    hint,
    action,
    link,
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
  return {
    subject,
    text,
    html: ticketHtml(call, locale, {
      headline,
      change,
      hint,
      answer,
      label: labels[answer],
      action,
      link,
    }),
  };
}

type ConfirmationDetails = RequestDetails & { venue: string; address: string | null };

export function confirmationEmail(call: ConfirmationDetails, locale: Locale, note = '') {
  const message = note.trim();
  const da = locale === 'da';
  const label = da ? 'Bekræftet' : 'Confirmed';
  const headline = da ? 'Pladsen er din!' : 'You’re in!';
  const hint = da ? 'Vi ses! Du behøver ikke at svare.' : 'See you there! No need to reply.';
  const part = clean(callPart(call, locale));
  const ensemble = clean(call.ensemble_name);
  const when = dateLabel(call.call_at, locale);
  const location = [clean(call.venue), clean(call.address || '')].filter(Boolean);
  const subject = [label, ensemble, part, when].join(' · ');
  const text = [
    headline,
    '',
    ...(message ? [message, ''] : []),
    part,
    ensemble,
    when,
    timeRange(call, locale),
    '',
    ...location,
    '',
    hint,
  ].join('\n');
  return {
    subject,
    text,
    html: ticketHtml(call, locale, {
      headline,
      message,
      label,
      answer: 'available',
      hint,
      location,
    }),
  };
}

export function invitationEmail(
  call: ConfirmationDetails & { sender: string; token: string; message?: string },
  locale: Locale,
  origin: string,
) {
  const da = locale === 'da';
  const label = da ? 'Forespørgsel' : 'Invitation';
  const headline = da ? 'Kan du spille?' : 'Can you play?';
  const sender = clean(call.sender);
  const message = call.message?.trim();
  const change = message
    ? (da ? 'Fra ' : 'From ') + sender
    : da
      ? `${sender} spørger, om du kan vikariere.`
      : `${sender} is looking for a substitute.`;
  const hint = da
    ? 'Svar ja, nej eller måske uden at logge ind. Linket er personligt.'
    : 'Reply yes, no or maybe without signing in. Keep this link private.';
  const location = [clean(call.venue), clean(call.address || '')].filter(Boolean);
  const action = da ? 'Svar i Tutti' : 'Reply in Tutti';
  const part = clean(callPart(call, locale));
  const ensemble = clean(call.ensemble_name);
  const when = dateLabel(call.call_at, locale);
  const link = new URL('/' + locale + '/calls/' + call.id + '?invite=' + call.token, origin).href;
  const calendar = new URL(
    '/' + locale + '/calls/' + call.id + '/tutti.ics?invite=' + call.token,
    origin,
  ).href;
  const subject = [headline, ensemble, part, when].join(' · ');
  const text = [
    headline,
    change,
    ...(message ? ['', message] : []),
    '',
    part,
    ensemble,
    when,
    timeRange(call, locale),
    ...location,
    '',
    hint,
    action,
    link,
    '',
    dictionary(locale).addCalendar,
    calendar,
  ].join('\n');
  return {
    subject,
    text,
    html: ticketHtml(call, locale, {
      headline,
      change,
      message,
      label,
      answer: 'invitation',
      hint,
      location,
      action,
      link,
      calendar,
    }),
  };
}

function ticketHtml(
  call: RequestDetails,
  locale: Locale,
  {
    headline,
    label,
    change,
    message,
    answer,
    hint,
    action,
    link,
    calendar,
    location,
  }: {
    headline: string;
    label: string;
    change?: string;
    message?: string;
    answer: Answer | 'invitation';
    hint: string;
    action?: string;
    link?: string;
    calendar?: string;
    location?: string[];
  },
) {
  const da = locale === 'da';
  const part = clean(callPart(call, locale));
  const ensemble = clean(call.ensemble_name);
  const when = dateLabel(call.call_at, locale);
  const time = timeRange(call, locale);
  const date = new Date(call.call_at);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(da ? 'da-DK' : 'en-GB', { ...options, timeZone: TIMEZONE }).format(
      date,
    );
  const day = format({ day: 'numeric' });
  const weekday = format({ weekday: 'short' }).replace('.', '').toUpperCase();
  const monthYear = format({ month: 'long', year: 'numeric' });
  const [icon, bg, ink] = {
    invitation: ['♪', '#ffe2c7', '#863000'],
    available: ['✓', '#d8f4df', '#105637'],
    unavailable: ['×', '#ffe0d8', '#842712'],
    maybe: ['?', '#ffedb9', '#644400'],
  }[answer];
  // Inline styles and table layout keep the ticket usable without remote images or CSS.
  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f5f4f1;color:#141414;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(ensemble)} · ${when} · ${time}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f5f4f1"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:500px;border-radius:20px;text-align:left;table-layout:fixed">
<tr><td style="padding:22px 6% 26px;font-family:Arial,Helvetica,sans-serif;color:#141414;overflow-wrap:anywhere;word-break:break-word">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="font-size:34px;letter-spacing:-2px;font-weight:900;color:#111111">tutti<span style="color:#ff5000">.</span></td>
<td align="right"><span style="display:inline-block;padding:7px 14px;border-radius:24px;background:${bg};color:${ink};font-size:16px;font-weight:bold">${icon}&nbsp; ${escapeHtml(label)}</span></td>
</tr></table>
<h1 style="margin:26px 0 0;font-size:30px;line-height:35px;letter-spacing:-1px">${escapeHtml(headline)}</h1>
${change ? `<p style="margin:8px 0 0;font-size:16px;color:#565656">${escapeHtml(change)}</p>` : ''}
${message ? `<p style="margin:18px 0 0;font-size:17px;line-height:24px;overflow-wrap:anywhere;word-break:break-word">${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fff1df" style="margin-top:22px;border-radius:14px;table-layout:fixed;color:#141414">
<tr><td style="padding:18px 18px 16px;border-bottom:2px dashed #cfbfa9">
<div style="font-size:22px;line-height:27px;font-weight:bold">${escapeHtml(part)}</div>
<div style="font-size:17px;line-height:23px;margin-top:4px">${escapeHtml(ensemble)}</div>
</td></tr>
<tr><td style="padding:16px 18px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="58" align="center" bgcolor="#ff620f" style="border-radius:9px;color:#111111;padding:6px 0">
<div style="font-size:13px;font-weight:bold;letter-spacing:1px">${weekday}</div>
<div style="font-size:26px;line-height:28px;font-weight:bold">${day}</div></td>
<td style="padding-left:14px;font-size:16px;line-height:23px">${monthYear}<br>
<strong style="font-size:19px">${time}</strong></td>
</tr></table></td></tr>
${location?.length ? `<tr><td style="padding:16px 18px;border-top:2px dashed #cfbfa9;font-size:16px;line-height:24px"><strong>${escapeHtml(location[0])}</strong>${location[1] ? `<br>${escapeHtml(location[1])}` : ''}</td></tr>` : ''}
</table>
${hint ? `<p style="margin:20px 0 0;font-size:16px;line-height:22px;color:#444444">${hint}</p>` : ''}
${
  link && action
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px"><tr>
<td bgcolor="#111111" align="center" style="border-radius:10px"><a href="${escapeHtml(link)}" style="display:block;padding:16px 10px;color:#ffffff;font-size:17px;line-height:22px;text-decoration:none;font-weight:bold">${action} &nbsp;→</a></td>
</tr></table>`
    : ''
}
${calendar ? `<p style="text-align:center;margin:16px 0 0"><a style="color:#333;font-size:15px" href="${escapeHtml(calendar)}">${dictionary(locale).addCalendar}</a></p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}
