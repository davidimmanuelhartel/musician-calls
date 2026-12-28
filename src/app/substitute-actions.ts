'use server';
import { invitationMessageLimit } from '@/lib/invitation';
import { eventTimes } from '@/lib/domain';
import { headers } from 'next/headers';
import { authOrigin } from '@/lib/auth-origin';
import { sendInvitation } from '@/lib/notify-reply';
import { memberPartSchema, partNumberSchema } from '@/lib/member-part';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { currentUser, supabaseServer } from '@/lib/supabase/server';
import { substituteSchema } from '@/lib/substitutes';
import type { ActionResult } from './actions';
export async function saveSubstitute(ensembleId: string, input: unknown): Promise<ActionResult> {
  const parsed = substituteSchema.safeParse(input);
  if (!z.uuid().safeParse(ensembleId).success || !parsed.success) return { error: 'required' };
  if (!(await currentUser())) return { error: 'authError' };
  const db = await supabaseServer();
  const { data, error } = await db.rpc('save_substitute', {
    ensemble: ensembleId,
    payload: parsed.data,
  });
  if (error) return { error: 'ensembleAccess' };
  revalidatePath('/', 'layout');
  return { success: true, id: data };
}
export async function removeSubstitute(ensembleId: string, id: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(ensembleId).success || !z.uuid().safeParse(id).success)
    return { error: 'required' };
  if (!(await currentUser())) return { error: 'authError' };
  const db = await supabaseServer();
  const { error } = await db.rpc('remove_substitute', { ensemble: ensembleId, substitute: id });
  if (error) return { error: 'ensembleAccess' };
  revalidatePath('/', 'layout');
  return { success: true };
}
export async function inviteSubstitute(
  callId: string,
  contact: { id: string; email: string | null; phone: string },
  replaceExisting = false,
): Promise<ActionResult & { token?: string; needsConfirmation?: boolean }> {
  if (!z.uuid().safeParse(callId).success || !z.uuid().safeParse(contact?.id).success)
    return { error: 'required' };
  if (!(await currentUser())) return { error: 'authError' };
  const db = await supabaseServer();
  const { data, error } = await db.rpc('prepare_invitation', {
    target_call: callId,
    recipient: contact.id,
    expected_email: contact.email ?? '',
    expected_phone: contact.phone,
    replace_existing: replaceExisting === true,
  });
  if (error?.message === 'already_invited') return { needsConfirmation: true };
  return error ? { error: 'inviteFailed' } : { success: true, token: data };
}

export async function requestSubstitute(input: unknown) {
  const parsed = z
    .object({
      ensemble: z.uuid(),
      contact: substituteSchema,
      locale: z.enum(['en', 'da']),
      requested_instrument: substituteSchema.shape.instrument.optional(),
      part_number: partNumberSchema,
      message: z.string().max(invitationMessageLimit).trim().optional(),
      via: z.enum(['email', 'sms', 'copy']),
      date: z.iso.date(),
      call_time: z.iso.time({ precision: -1 }),
      end_time: z.union([z.iso.time({ precision: -1 }), z.literal('')]),
    })
    .safeParse(input);
  if (!parsed.success) return { error: 'required' } as const;
  const {
    ensemble,
    contact,
    locale,
    via,
    message,
    requested_instrument,
    part_number,
    ...schedule
  } = parsed.data;
  if (via === 'email' && !contact.email) return { error: 'required' } as const;
  let times;
  try {
    times = eventTimes({ ...schedule, performance_time: '' });
  } catch {
    return { error: 'requestTimeError' } as const;
  }
  const db = await supabaseServer();
  const { data, error } = await db.rpc(
    via === 'email' ? 'request_by_email' : 'request_substitute',
    {
      ensemble,
      recipient: contact.id,
      starts: times.call_at,
      ends: times.end_at,
      expected: { ...contact, requested_instrument, part_number },
    },
  );
  const result = z
    .object({
      id: z.uuid(),
      token: z.string().regex(/^[0-9a-f]{64}$/),
      ensemble_name: z.string(),
      venue: z.string(),
      sender: z.string(),
      instrument: substituteSchema.shape.instrument,
      position: z.string().nullable(),
      address: z.string().nullable().optional(),
      email: z.email().optional(),
    })
    .safeParse(data);
  if (error?.message === 'recent_request') return { error: 'recentRequest' } as const;
  if (error?.message === 'rate_limited') return { error: 'rateLimited' } as const;
  if (error || !result.success) return { error: 'requestFailed' } as const;
  const request = {
    ...result.data,
    message,
    ...times,
    ensemble_id: ensemble,
    address: result.data.address ?? null,
  };
  const sent =
    via === 'email' &&
    !!request.email &&
    !!process.env.APP_URL &&
    (await sendInvitation(
      request,
      request.email,
      locale,
      authOrigin((await headers()).get('origin'), process.env.APP_URL),
    ));
  revalidatePath('/', 'layout');
  return { request, sent };
}

export async function updateProfile(input: unknown) {
  const parsed = memberPartSchema
    .safeExtend({
      name: z.string().trim().min(1).max(100),
      phone: z.string().trim().max(40),
      ensemble: z.uuid().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { error: 'required' } as const;
  const user = await currentUser();
  if (!user) return { error: 'authError' } as const;
  const db = await supabaseServer();
  const { name, phone, instrument, ensemble, part_number } = parsed.data;
  const { error } = ensemble
    ? await db.rpc('save_member_profile', {
        ensemble,
        member_name: name,
        member_phone: phone,
        player_instrument: instrument,
        player_part: part_number,
      })
    : await db
        .from('organizer_profiles')
        .upsert({ id: user.id, name, phone: phone || null, instrument: instrument || null });
  if (error) return { error: 'genericError' } as const;
  revalidatePath('/', 'layout');
  return { success: true } as const;
}
