export type ApiErrorBody = {
  statusCode?: number;
  code?: string;
  message?: string;
  details?: unknown;
  feature?: string;
  requiredPlan?: string;
  limit?: number;
};

/** Typed error for every failed API call. `code` is the stable machine-readable code. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly feature?: string;
  readonly requiredPlan?: string;
  readonly limit?: number;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code || (status === 0 ? 'NETWORK_ERROR' : 'UNKNOWN_ERROR');
    this.details = body.details;
    this.feature = body.feature;
    this.requiredPlan = body.requiredPlan;
    this.limit = body.limit;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** FEATURE_LOCKED / LIMIT_REACHED open the upgrade dialog instead of a raw error (PLAN.md 16.4). */
export function isEntitlementError(error: unknown): error is ApiError {
  return isApiError(error) && (error.code === 'FEATURE_LOCKED' || error.code === 'LIMIT_REACHED');
}
