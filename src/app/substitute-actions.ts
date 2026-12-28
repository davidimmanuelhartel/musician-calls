'use server';
import { eventTimes } from '@/lib/domain';
import { instruments } from '@/lib/i18n';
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
      date: z.iso.date(),
      call_time: z.iso.time({ precision: -1 }),
      end_time: z.union([z.iso.time({ precision: -1 }), z.literal('')]),
    })
    .safeParse(input);
  if (!parsed.success) return { error: 'required' } as const;
  const { ensemble, contact, ...schedule } = parsed.data;
  let times;
  try {
    times = eventTimes({ ...schedule, performance_time: '' });
  } catch {
    return { error: 'requestTimeError' } as const;
  }
  const db = await supabaseServer();
  const { data, error } = await db.rpc('request_substitute', {
    ensemble,
    recipient: contact.id,
    starts: times.call_at,
    ends: times.end_at,
    expected: contact,
  });
  const result = z
    .object({
      id: z.uuid(),
      token: z.string().regex(/^[0-9a-f]{64}$/),
      ensemble_name: z.string(),
      venue: z.string(),
      sender: z.string(),
    })
    .safeParse(data);
  if (error || !result.success) return { error: 'requestFailed' } as const;
  revalidatePath('/', 'layout');
  return {
    request: {
      ...result.data,
      ...times,
      ensemble_id: ensemble,
      instrument: contact.instrument,
      position: null,
    },
  };
}

export async function updateProfile(input: unknown) {
  const parsed = z
    .object({
      name: z.string().trim().min(1).max(100),
      phone: z.string().trim().max(40),
      instrument: z.union([
        z.enum(Object.keys(instruments) as [string, ...string[]]),
        z.literal(''),
      ]),
    })
    .safeParse(input);
  if (!parsed.success) return { error: 'required' } as const;
  const user = await currentUser();
  if (!user) return { error: 'authError' } as const;
  const db = await supabaseServer();
  const { name, phone, instrument } = parsed.data;
  const { error } = await db
    .from('organizer_profiles')
    .upsert({ id: user.id, name, phone: phone || null, instrument: instrument || null });
  if (error) return { error: 'genericError' } as const;
  revalidatePath('/', 'layout');
  return { success: true } as const;
}
