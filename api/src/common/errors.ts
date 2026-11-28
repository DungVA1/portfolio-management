import { HttpException, HttpStatus } from '@nestjs/common';

/** Stable machine-readable error codes (PLAN.md section 6, docs/api-contract.md). */
export const ErrorCode = {
  ValidationError: 'VALIDATION_ERROR',
  Unauthorized: 'UNAUTHORIZED',
  InvalidCredentials: 'INVALID_CREDENTIALS',
  InvalidCurrentPassword: 'INVALID_CURRENT_PASSWORD',
  InvalidRefreshToken: 'INVALID_REFRESH_TOKEN',
  Forbidden: 'FORBIDDEN',
  FeatureLocked: 'FEATURE_LOCKED',
  LimitReached: 'LIMIT_REACHED',
  NotFound: 'NOT_FOUND',
  EmailTaken: 'EMAIL_TAKEN',
  InsufficientQuantity: 'INSUFFICIENT_QUANTITY',
  RateLimited: 'RATE_LIMITED',
  PriceNotAvailable: 'PRICE_NOT_AVAILABLE',
  InternalError: 'INTERNAL_ERROR',
} as const;
export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export type ErrorBody = {
  statusCode: number;
  code: ErrorCodeValue;
  message: string;
  details?: unknown;
  [extra: string]: unknown;
};

export class AppException extends HttpException {
  constructor(status: HttpStatus, code: ErrorCodeValue, message: string, extra: Record<string, unknown> = {}) {
    super({ statusCode: status, code, message, ...extra } satisfies ErrorBody, status);
  }
}

export const notFound = (what = 'Resource') => new AppException(HttpStatus.NOT_FOUND, ErrorCode.NotFound, `${what} not found`);
export const unauthorized = (message = 'Authentication required') =>
  new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.Unauthorized, message);
