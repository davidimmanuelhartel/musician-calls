import { z } from 'zod';
import { instrumentName, instruments, type Locale } from './i18n';

export const partNumberSchema = z
  .union([
    z
      .string()
      .regex(/^[1-9]\d?$/)
      .transform(Number),
    z.literal('').transform(() => null),
  ])
  .default(null);

export const memberPartSchema = z
  .object({
    instrument: z
      .union([z.enum(Object.keys(instruments) as [string, ...string[]]), z.literal('')])
      .default(''),
    part_number: partNumberSchema,
  })
  .refine((value) => value.part_number === null || !!value.instrument);

export function partLabel(instrument: string, part: number | null, locale: Locale) {
  const name = instrumentName(instrument, locale);
  return part ? `${name} ${part}` : name;
}
