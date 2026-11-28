import { HttpStatus, PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { AppException, ErrorCode } from './errors.js';

/** Validates input with a zod schema. Schemas should be strict() so unknown fields are rejected. */
export class ZodValidationPipe<S extends z.ZodType> implements PipeTransform<unknown, z.output<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.output<S> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.ValidationError, 'Invalid request', {
      details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
}
