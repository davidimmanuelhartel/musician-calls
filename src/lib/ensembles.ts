import { z } from 'zod';
import { ensembleTypes, seatingSchema } from './seating';
import type { Database } from './database.types';
export type Ensemble = Database['public']['Tables']['ensembles']['Row'];
const optionalTime = z.union([z.iso.time({ precision: -1 }), z.literal('')]).default('');
export const ensembleSchema = z
  .object({
    id: z.uuid(),
    ensemble_type: z.enum(Object.keys(ensembleTypes) as [string, ...string[]]).default('custom'),
    seating: seatingSchema.default([]),
    rehearsal_start: optionalTime,
    rehearsal_end: optionalTime,
    name: z.string().trim().min(1).max(150),
    venue: z.string().trim().min(1).max(200),
    address: z.string().trim().max(300).default(''),
    organizer_name: z.string().trim().min(1).max(100),
    organizer_phone: z.string().trim().max(40).default(''),
  })
  .refine(
    ({ rehearsal_start: start, rehearsal_end: end }) =>
      (!start && !end) || (!!start && start < end),
    { path: ['rehearsal_end'] },
  );
export const joinSchema = z.object({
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
