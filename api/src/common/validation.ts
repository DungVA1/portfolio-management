import { HttpStatus, ValidationPipe, type PipeTransform, type ValidationError } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { ValidateIf, registerDecorator, type ValidationOptions } from 'class-validator';
import { AppException, ErrorCode } from './errors.js';

export type ValidationDetail = { path: string; message: string };

export function validationFailed(details: ValidationDetail[]): AppException {
  return new AppException(HttpStatus.BAD_REQUEST, ErrorCode.ValidationError, 'Invalid request', { details });
}

/** class-validator errors -> [{ path, message }] (docs/api-contract.md). */
export function toValidationDetails(errors: ValidationError[], parent = ''): ValidationDetail[] {
  return errors.flatMap((e) => {
    const path = parent ? `${parent}.${e.property}` : e.property;
    const own = Object.values(e.constraints ?? {}).map((message) => ({ path, message }));
    return [...own, ...toValidationDetails(e.children ?? [], path)];
  });
}

/**
 * Global pipe for every @Body/@Query/@Param typed with a DTO class.
 * - whitelist + forbidNonWhitelisted: unknown fields are rejected, not silently dropped.
 * - transform: handlers receive DTO instances with @Transform applied (trim, lowercase, Date, defaults).
 * - No implicit conversion: every coercion is an explicit @Transform in the DTO.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    stopAtFirstError: true, // one message per field (decorators run bottom-up)
    validationError: { target: false, value: false }, // never echo submitted values (passwords)
    exceptionFactory: (errors) => validationFailed(toValidationDetails(errors)),
  });
}

/**
 * For PATCH bodies: rejects a body with no fields. Runs after the global ValidationPipe, so unknown
 * fields are already rejected. Counts only defined values, because with ES2022 class fields every
 * declared DTO property exists on the instance (as undefined) even when it was not sent.
 */
export class NonEmptyBodyPipe implements PipeTransform<object, object> {
  transform(value: object): object {
    if (!Object.values(value).some((v) => v !== undefined)) throw validationFailed([{ path: '', message: 'nothing to update' }]);
    return value;
  }
}

/**
 * Optional, but null is rejected. (class-validator's @IsOptional() also accepts null,
 * which would let `{ "quantity": null }` reach the service.)
 */
export const IsOptionalDefined = (): PropertyDecorator => ValidateIf((_, v) => v !== undefined);

/** class-transformer's @Transform, with the incoming value typed as unknown instead of any. */
export const TransformValue = (fn: (value: unknown) => unknown): PropertyDecorator => Transform(({ value }: { value: unknown }) => fn(value));

export const Trim = (): PropertyDecorator => TransformValue((v) => (typeof v === 'string' ? v.trim() : v));

/**
 * Positive decimal sent as a JSON number or numeric string; the DTO property ends up a string
 * so decimal.js never sees a float. At most 14 integer digits and `maxDecimals` decimals.
 */
export function IsPositiveDecimal(maxDecimals = 4, options?: ValidationOptions): PropertyDecorator {
  const pattern = new RegExp(`^\\d{1,14}(\\.\\d{1,${maxDecimals}})?$`);
  return (target, propertyName) => {
    TransformValue((v) => (typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : v))(target, propertyName);
    registerDecorator({
      name: 'isPositiveDecimal',
      target: target.constructor,
      propertyName: propertyName as string,
      options,
      validator: {
        validate: (v: unknown) => typeof v === 'string' && pattern.test(v) && Number(v) > 0,
        defaultMessage: () => `must be a positive number with at most ${maxDecimals} decimals`,
      },
    });
  };
}

/** Both properties are sent, or neither. Put it on the second property of the pair. */
export function IsSentWith(other: string, options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    registerDecorator({
      name: 'isSentWith',
      target: target.constructor,
      propertyName: propertyName as string,
      constraints: [other],
      options,
      validator: {
        validate: (v: unknown, args) => (v === undefined) === ((args?.object as Record<string, unknown> | undefined)?.[other] === undefined),
        defaultMessage: () => `${other} and ${propertyName as string} must be sent together`,
      },
    });
  };
}

/** Same pattern the API accepted before (zod 4's email regex): ASCII only, no quoted local part. */
export const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

/** RFC 3339 date-time with seconds and an explicit offset (Z or +hh:mm). */
const ISO_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

export function parseIsoDateTime(s: string): Date | null {
  const m = ISO_DATE_TIME.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate(); // rejects 2024-02-30 instead of rolling over
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth) return null;
  const date = new Date(s);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * ISO 8601 date-time string -> Date, within [earliest, now + maxFutureMs].
 * The property type is Date after transformation.
 */
export function IsIsoDateTime(range: { earliest: Date; maxFutureMs: number }, options?: ValidationOptions): PropertyDecorator {
  return (target, propertyName) => {
    TransformValue((v) => (typeof v === 'string' ? (parseIsoDateTime(v) ?? v) : v))(target, propertyName);
    registerDecorator({
      name: 'isIsoDateTime',
      target: target.constructor,
      propertyName: propertyName as string,
      options,
      validator: {
        validate: (v: unknown) =>
          v instanceof Date && v.getTime() <= Date.now() + range.maxFutureMs && v.getTime() >= range.earliest.getTime(),
        defaultMessage: (args) => {
          const v: unknown = args?.value;
          if (!(v instanceof Date)) return 'must be an ISO 8601 date-time';
          return v.getTime() > Date.now() ? 'must not be in the future' : 'is too far in the past';
        },
      },
    });
  };
}
