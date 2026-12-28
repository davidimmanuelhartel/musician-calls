import { calendarEvent } from '@/lib/calendar';
import { callAccess } from '@/lib/call-access';
import { isLocale } from '@/lib/i18n';
import { callStatus } from '@/lib/domain';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string; id: string }> },
) {
  const { locale, id } = await params;
  const token = new URL(request.url).searchParams.get('invite');
  const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
  const access = token ? await callAccess(id, token) : null;
  if (
    !isLocale(locale) ||
    !access ||
    access.member ||
    (callStatus(access.call) !== 'open' && !access.confirmed)
  ) {
    return new Response(null, { status: 404, headers });
  }
  return new Response(calendarEvent(access.call, locale, !!access.confirmed), {
    headers: {
      ...headers,
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="tutti.ics"',
    },
  });
}
