import { TIMEZONE, dateLabel, timeRange, type Answer } from './domain';
import { dictionary, instrumentName, type Locale } from './i18n';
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
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
  const part = clean(call.position || instrumentName(call.instrument, locale));
  const when = dateLabel(call.call_at, locale);
  const status = previous ? labels[previous] + ' → ' + labels[answer] : labels[answer];
  const da = locale === 'da';
  const player = clean(name);
  const ensemble = clean(call.ensemble_name);
  const time = timeRange(call, locale);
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
  const text = [headline, change, '', part, ensemble, when, time, '', hint, action, link]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n');
  const date = new Date(call.call_at);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(da ? 'da-DK' : 'en-GB', { ...options, timeZone: TIMEZONE }).format(
      date,
    );
  const day = format({ day: 'numeric' });
  const weekday = format({ weekday: 'short' }).replace('.', '').toUpperCase();
  const monthYear = format({ month: 'long', year: 'numeric' });
  const [icon, bg, ink] = {
    available: ['✓', '#d8f4df', '#105637'],
    unavailable: ['×', '#ffe0d8', '#842712'],
    maybe: ['?', '#ffedb9', '#644400'],
  }[answer];
  // Inline styles and table layout keep the ticket usable without remote images or CSS.
  const html = `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f5f4f1;color:#141414;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(ensemble)} · ${when} · ${time}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f5f4f1"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:500px;border-radius:20px;text-align:left;table-layout:fixed">
<tr><td style="padding:22px 6% 26px;font-family:Arial,Helvetica,sans-serif;color:#141414;overflow-wrap:anywhere;word-break:break-word">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="font-size:34px;letter-spacing:-2px;font-weight:900;color:#111111">tutti<span style="color:#ff5000">.</span></td>
<td align="right"><span style="display:inline-block;padding:7px 14px;border-radius:24px;background:${bg};color:${ink};font-size:16px;font-weight:bold">${icon}&nbsp; ${labels[answer]}</span></td>
</tr></table>
<h1 style="margin:26px 0 0;font-size:30px;line-height:35px;letter-spacing:-1px">${escapeHtml(headline)}</h1>
${change ? `<p style="margin:8px 0 0;font-size:16px;color:#565656">${change}</p>` : ''}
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
</tr></table></td></tr></table>
${hint ? `<p style="margin:20px 0 0;font-size:16px;line-height:22px;color:#444444">${hint}</p>` : ''}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px"><tr>
<td bgcolor="#111111" align="center" style="border-radius:10px"><a href="${escapeHtml(link)}" style="display:block;padding:16px 10px;color:#ffffff;font-size:17px;line-height:22px;text-decoration:none;font-weight:bold">${action} &nbsp;→</a></td>
</tr></table>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}
