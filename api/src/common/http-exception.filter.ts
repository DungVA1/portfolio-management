import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ErrorCode, type ErrorBody, type ErrorCodeValue } from './errors.js';

const STATUS_CODES: Partial<Record<number, ErrorCodeValue>> = {
  400: ErrorCode.ValidationError,
  401: ErrorCode.Unauthorized,
  403: ErrorCode.Forbidden,
  404: ErrorCode.NotFound,
  429: ErrorCode.RateLimited,
};

/**
 * Every error leaves the API as { statusCode, code, message, details? }. Never includes stack traces.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpError');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const body = this.toBody(exception);

    if (body.statusCode === 429) {
      body.code = ErrorCode.RateLimited;
      body.message = 'Too many requests, please try again later';
      ensureRetryAfter(res, typeof body.retryAfter === 'number' ? body.retryAfter : undefined);
    }
    if (body.statusCode >= 500) {
      // log method + path only (never headers or bodies: they can contain tokens or passwords)
      this.logger.error(`${req.method} ${req.path} failed`, exception instanceof Error ? exception.stack : undefined);
    }
    if (!res.headersSent) res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ErrorBody {
    if (exception instanceof ThrottlerException) {
      return { statusCode: 429, code: ErrorCode.RateLimited, message: 'Too many requests' };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'object' && response !== null && 'code' in response) {
        return response as ErrorBody;
      }
      const message =
        typeof response === 'string'
          ? response
          : typeof (response as { message?: unknown }).message === 'string'
            ? (response as { message: string }).message
            : exception.message;
      return { statusCode: status, code: STATUS_CODES[status] ?? (status >= 500 ? ErrorCode.InternalError : ErrorCode.ValidationError), message };
    }
    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, code: ErrorCode.InternalError, message: 'Internal server error' };
  }
}

/** @nestjs/throttler sets Retry-After-<name> for named throttlers; expose a plain Retry-After too. */
function ensureRetryAfter(res: Response, seconds?: number): void {
  if (seconds !== undefined) return void res.setHeader('Retry-After', String(seconds));
  if (res.getHeader('Retry-After')) return;
  const named = Object.entries(res.getHeaders()).find(([name]) => name.toLowerCase().startsWith('retry-after-'));
  res.setHeader('Retry-After', named ? String(named[1]) : '60');
}
