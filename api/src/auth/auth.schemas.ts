import { z } from 'zod';

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export const credentialsSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email('must be a valid email').max(254)),
    password: z.string().min(PASSWORD_MIN, `must be at least ${PASSWORD_MIN} characters`).max(PASSWORD_MAX, `must be at most ${PASSWORD_MAX} characters`),
  })
  .strict();
export type Credentials = z.output<typeof credentialsSchema>;
