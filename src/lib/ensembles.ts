import { memberPartSchema } from './member-part';
import { z } from 'zod';
import { ensembleTypes, seatingSchema } from './seating';
import type { Database } from './database.types';
export type Ensemble = Database['public']['Tables']['ensembles']['Row'];
const optionalTime = z.union([z.iso.time({ precision: -1 }), z.literal('')]).default('');
export const rehearsalSchema = z
  .object({
    rehearsal_interval: z.number().int().min(1).max(3).default(1),
    rehearsal_from: z.iso.date().nullable().default(null),
    rehearsal_days: z.array(z.number().int().min(1).max(7)).max(7).default([]),
    rehearsal_start: optionalTime,
    rehearsal_end: optionalTime,
  })
  .refine(
    ({ rehearsal_interval, rehearsal_from, rehearsal_days }) =>
      rehearsal_interval === 1
        ? rehearsal_from === null
        : !!rehearsal_from && rehearsal_days.length > 0,
    { path: ['rehearsal_from'] },
  )
  .refine(
    ({ rehearsal_days: days, rehearsal_start: start, rehearsal_end: end }) =>
      (!start && !end && !days.length) || (!!start && start < end),
    { path: ['rehearsal_end'] },
  );
export const ensembleSchema = rehearsalSchema.safeExtend({
  id: z.uuid(),
  ensemble_type: z.enum(Object.keys(ensembleTypes) as [string, ...string[]]).default('custom'),
  seating: seatingSchema.default([]),
  name: z.string().trim().min(1).max(150),
  venue: z.string().trim().min(1).max(200),
  address: z.string().trim().max(300).default(''),
  organizer_name: z.string().trim().min(1).max(100),
  organizer_phone: z.string().trim().max(40).default(''),
});
export const joinSchema = memberPartSchema.safeExtend({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40).default(''),
});
export function ensembleDefaults(ensemble: Ensemble) {
  return {
    ensemble_id: ensemble.id,
    call_time: ensemble.rehearsal_start?.slice(0, 5) || '',
    end_time: ensemble.rehearsal_end?.slice(0, 5) || '',
    venue: ensemble.venue,
    address: ensemble.address,
    description: '',
    compensation_type: 'negotiable',
    compensation_amount: '',
    currency: 'DKK',
  };
}
