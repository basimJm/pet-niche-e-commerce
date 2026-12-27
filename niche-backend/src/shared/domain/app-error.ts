import type { ErrorCode } from './error-codes.js';

export interface ErrorDetail {
  field?: string;
  rule?: string;
  /** Filled from the validation catalog by the exception filter when omitted. */
  message?: string;
}

export interface AppErrorOptions {
  details?: ErrorDetail[];
  /** Values interpolated into the localized message, e.g. `{ seconds: 30 }`. */
  params?: Record<string, string | number>;
  retryAfterSeconds?: number;
  cause?: unknown;
}

/** Framework-free business/domain error. Mapped to HTTP by the exception filter. */
export class AppError extends Error {
  readonly details: ErrorDetail[];
  readonly params: Record<string, string | number>;
  readonly retryAfterSeconds?: number;

  constructor(
    readonly code: ErrorCode,
    options: AppErrorOptions = {},
  ) {
    super(code, { cause: options.cause });
    this.name = 'AppError';
    this.details = options.details ?? [];
    this.params = options.params ?? {};
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}
