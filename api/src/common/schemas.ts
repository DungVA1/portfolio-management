import { z } from 'zod';

/** Positive decimal given as a number or a numeric string, max 4 decimals, returned as a string. */
export const positiveDecimal = (maxDecimals = 4) =>
  z
    .union([z.number(), z.string().trim()])
    .transform((v) => String(v))
    .refine((v) => new RegExp(`^\\d{1,14}(\\.\\d{1,${maxDecimals}})?$`).test(v), `must be a positive number with at most ${maxDecimals} decimals`)
    .refine((v) => Number(v) > 0, 'must be greater than 0');

export const uuidParam = z.uuid();
