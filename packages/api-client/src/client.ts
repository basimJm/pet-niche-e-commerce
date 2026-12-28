import createClient from 'openapi-fetch';
import { ApiError, NetworkError } from '@niche/core';
import type { ApiErrorDetail } from '@niche/core';

export interface ApiBody<T> {
  success: true;
  data: T;
  meta?: unknown;
  message?: string;
}

export interface Page<T> {
  items: T;
  meta: { page: number; limit: number; total: number; totalPages: number };
}

interface Result {
  data?: unknown;
  error?: unknown;
  response: Response;
}

const asErrorBody = (value: unknown) => {
  const body = value as { error?: { code?: string; message?: string; details?: ApiErrorDetail[] }; requestId?: string } | null;
  const code = body?.error?.code;
  return code ? { error: { ...body.error, code }, requestId: body.requestId } : null;
};

function toError({ error, response }: Result): ApiError {
  const parsed = asErrorBody(error);
  if (!parsed) return new ApiError('UNKNOWN_ERROR', response.statusText || 'Request failed', response.status);
  return new ApiError(
    parsed.error.code,
    parsed.error.message ?? '',
    response.status,
    parsed.error.details ?? [],
    parsed.requestId,
  );
}

/** Returns `data` of a successful envelope; throws ApiError for every failure. */
export async function unwrap<T>(call: Promise<{ data?: ApiBody<T>; error?: unknown; response: Response }>): Promise<T> {
  const result = await call;
  if (result.data === undefined || !result.response.ok) throw toError(result);
  return result.data.data;
}

/** Same as `unwrap` for paginated lists; `M` types extra endpoint-specific `meta` fields (e.g. finance `pending`). */
export async function unwrapPage<T, M extends object = object>(
  call: Promise<{ data?: ApiBody<T> & { meta: Page<T>['meta'] & M }; error?: unknown; response: Response }>,
): Promise<{ items: T; meta: Page<T>['meta'] & M }> {
  const result = await call;
  if (result.data === undefined || !result.response.ok) throw toError(result);
  return { items: result.data.data, meta: result.data.meta };
}

export { createClient, NetworkError };
