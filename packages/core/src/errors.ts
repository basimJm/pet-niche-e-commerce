export interface ApiErrorDetail {
  field?: string | undefined;
  rule?: string | undefined;
  message?: string | undefined;
}

/** A failed API call. `code` is the stable machine code; `message` is already localized by the server. */
export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
    readonly details: ApiErrorDetail[] = [],
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Field-level messages keyed by field, for forms. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const d of this.details) {
      if (d.field && d.message && !(d.field in out)) out[d.field] = d.message;
    }
    return out;
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

export const isErrorCode = (value: unknown, code: string): boolean => isApiError(value) && value.code === code;

/** Network failure or timeout: no response from the server. */
export class NetworkError extends Error {
  constructor(message = 'Network request failed') {
    super(message);
    this.name = 'NetworkError';
  }
}
