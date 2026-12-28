import 'server-only';
import { calendarEvent } from './calendar';
import { createHash, randomUUID } from 'node:crypto';
import { supabaseAdmin } from './supabase/server';
import { confirmationEmail, invitationEmail, replyEmail } from './reply-email';
import type { Locale } from './i18n';
import type { Answer } from './domain';

export async function notifyReply(
  {
    call_id: id,
    availability,
    previous,
  }: { call_id: string; availability: Answer; previous?: Answer },
  token: string,
  locale: Locale,
) {
  const { APP_URL, RESEND_API_KEY, TUTTI_EMAIL_FROM } = process.env;
  if (!APP_URL || !RESEND_API_KEY || !TUTTI_EMAIL_FROM) {
    console.warn('Reply email disabled: missing sender configuration');
    return;
  }
  try {
    const db = supabaseAdmin();
    const [callResult, inviteResult] = await Promise.all([
      db
        .from('calls')
        .select('id,ensemble_id,organizer_id,ensemble_name,instrument,position,call_at,end_at')
        .eq('id', id)
        .single(),
      db
        .from('call_invitations')
        .select('substitute_id')
        .eq('call_id', id)
        .eq('token_hash', createHash('sha256').update(token).digest('hex'))
        .single(),
    ]);
    const call = callResult.data;
    const invite = inviteResult.data;
    if (!call || !invite) throw new Error('request lookup');
    // Only the original requester, still in this ensemble, may receive the reply.
    const [member, reply, account] = await Promise.all([
      db
        .from('ensemble_members')
        .select('user_id')
        .eq('ensemble_id', call.ensemble_id)
        .eq('user_id', call.organizer_id)
        .maybeSingle(),
      db
        .from('responses')
        .select('name,availability')
        .eq('call_id', id)
        .eq('substitute_id', invite.substitute_id)
        .maybeSingle(),
      db.auth.admin.getUserById(call.organizer_id),
    ]);
    if (member.error || reply.error || account.error) throw new Error('recipient lookup');
    const user = account.data.user;
    if (
      !member.data ||
      !user?.email_confirmed_at ||
      !user.email ||
      reply.data?.availability !== availability
    )
      return;
    const message = replyEmail(call, reply.data.name, availability, previous, locale, APP_URL);
    await sendEmail(RESEND_API_KEY, { ...message, from: TUTTI_EMAIL_FROM, to: [user.email] });
  } catch {
    // The guest's answer is already committed. Never log the token or personal data.
    console.error('Reply notification failed');
  }
}

async function sendEmail(
  key: string,
  message: {
    from: string;
    to: string[];
    subject: string;
    text: string;
    html: string;
    attachments?: { filename: string; content: string; content_type: string }[];
  },
  id: string = randomUUID(),
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Idempotency-Key': id,
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);
    if (response?.ok) return true;
    if (response && response.status < 500 && response.status !== 429) {
      console.error('Tutti email rejected', response.status);
      return false;
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  throw new Error('delivery unavailable');
}

export function canEmailPlayer(email: string | null) {
  const { RESEND_API_KEY, TUTTI_EMAIL_FROM, TUTTI_TEST_RECIPIENT } = process.env;
  return !!(
    email &&
    RESEND_API_KEY &&
    TUTTI_EMAIL_FROM &&
    (!TUTTI_EMAIL_FROM.includes('@resend.dev') ||
      email.toLowerCase() === TUTTI_TEST_RECIPIENT?.toLowerCase())
  );
}

// Called only after select_musician has atomically filled the position.
export async function notifySelection(
  callId: string,
  responseId: string,
  locale: Locale,
  message: string,
) {
  try {
    const { RESEND_API_KEY, TUTTI_EMAIL_FROM } = process.env;
    if (!RESEND_API_KEY || !TUTTI_EMAIL_FROM) return;
    const db = supabaseAdmin();
    const [request, reply] = await Promise.all([
      db
        .from('calls')
        .select(
          'id,ensemble_id,ensemble_name,position,instrument,call_at,end_at,venue,address,published_at,filled_at',
        )
        .eq('id', callId)
        .eq('status', 'filled')
        .single(),
      db
        .from('responses')
        .select('email,substitute_id,confirmation_sent_at')
        .eq('id', responseId)
        .eq('call_id', callId)
        .eq('selected', true)
        .single(),
    ]);
    if (request.error || reply.error) throw new Error('selection lookup');
    const r = reply.data;
    if (!r.email || !r.substitute_id || r.confirmation_sent_at) return;
    if (!canEmailPlayer(r.email)) return;
    const contact = await db
      .from('ensemble_substitutes')
      .select('email')
      .eq('id', r.substitute_id)
      .eq('ensemble_id', request.data.ensemble_id)
      .maybeSingle();
    if (contact.error) throw new Error('contact lookup');
    if (contact.data?.email !== r.email) return;
    const sent = await sendEmail(
      RESEND_API_KEY,
      {
        ...confirmationEmail(request.data, locale, message),
        attachments: [
          {
            filename: 'tutti.ics',
            content_type: 'text/calendar',
            content: Buffer.from(calendarEvent(request.data, locale, true)).toString('base64'),
          },
        ],
        from: TUTTI_EMAIL_FROM,
        to: [r.email],
      },
      'confirmation/' + responseId,
    );
    if (sent) {
      const { error } = await db
        .from('responses')
        .update({ confirmation_sent_at: new Date().toISOString() })
        .eq('id', responseId)
        .eq('call_id', callId)
        .eq('selected', true);
      if (error) throw new Error('receipt');
    }
  } catch {
    console.error('Could not verify confirmation email');
  }
}

export async function sendInvitation(
  request: Parameters<typeof invitationEmail>[0],
  email: string,
  locale: Locale,
  origin: string,
) {
  const { RESEND_API_KEY, TUTTI_EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !TUTTI_EMAIL_FROM || !canEmailPlayer(email)) return false;
  try {
    return await sendEmail(
      RESEND_API_KEY,
      { ...invitationEmail(request, locale, origin), from: TUTTI_EMAIL_FROM, to: [email] },
      'invitation/' + request.id,
    );
  } catch {
    console.error('Could not verify invitation delivery');
    return false;
  }
}
