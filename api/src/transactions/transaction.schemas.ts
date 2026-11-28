import { z } from 'zod';
import { positiveDecimal } from '../common/schemas.js';
import { UNITS } from '../common/units.js';

/** Small allowance for clock skew between the browser and the server. */
export const FUTURE_SKEW_MS = 5 * 60_000;
const EARLIEST = new Date('1990-01-01T00:00:00Z');

const occurredAt = z.iso
  .datetime({ offset: true, error: 'must be an ISO 8601 date-time' })
  .transform((s) => new Date(s))
  .refine((d) => d.getTime() <= Date.now() + FUTURE_SKEW_MS, 'must not be in the future')
  .refine((d) => d.getTime() >= EARLIEST.getTime(), 'is too far in the past');

const fields = {
  type: z.enum(['BUY', 'SELL']),
  quantity: positiveDecimal(4),
  unit: z.enum(UNITS),
  price: positiveDecimal(4),
  priceUnit: z.enum(UNITS),
  occurredAt,
  note: z.string().trim().max(500).nullish().transform((v) => (v ? v : null)),
};

export const createTransactionSchema = z.object(fields).strict();

export const updateTransactionSchema = z
  .object(fields)
  .partial()
  .strict()
  .refine((v) => (v.quantity === undefined) === (v.unit === undefined), { message: 'quantity and unit must be sent together', path: ['unit'] })
  .refine((v) => (v.price === undefined) === (v.priceUnit === undefined), { message: 'price and priceUnit must be sent together', path: ['priceUnit'] })
  .refine((v) => Object.keys(v).length > 0, { message: 'nothing to update' });

export type CreateTransactionInput = z.output<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.output<typeof updateTransactionSchema>;
