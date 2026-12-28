import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { supabaseAdmin } from './supabase/server';
import { replyEmail } from './reply-email';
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
    await sendReplyEmail(RESEND_API_KEY, { ...message, from: TUTTI_EMAIL_FROM, to: [user.email] });
  } catch {
    // The guest's answer is already committed. Never log the token or personal data.
    console.error('Reply notification failed');
  }
}

async function sendReplyEmail(
  key: string,
  message: { from: string; to: string[]; subject: string; text: string; html: string },
) {
  const id = randomUUID();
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
    if (response?.ok) return;
    if (response && response.status < 500 && response.status !== 429) {
      console.error('Reply email rejected', response.status);
      return;
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  throw new Error('delivery unavailable');
}
