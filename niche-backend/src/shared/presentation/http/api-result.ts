import type { MessageKey } from '../../i18n/message-keys.js';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type ResponseMeta = Record<string, unknown>;

/** Explicit success result; controllers may also return plain data. */
export class ApiResult<T = unknown> {
  constructor(
    readonly data: T,
    readonly meta: ResponseMeta = {},
    readonly message?: MessageKey,
  ) {}
}

export function ok<T>(
  data: T,
  options: { meta?: ResponseMeta; message?: MessageKey } = {},
): ApiResult<T> {
  return new ApiResult(data, options.meta ?? {}, options.message);
}

export function paginated<T>(items: T[], page: PageMeta): ApiResult<T[]> {
  return new ApiResult(items, { ...page });
}

export interface SuccessBody<T = unknown> {
  success: true;
  data: T;
  meta: ResponseMeta;
  message: string;
}

export interface ErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details: unknown[];
  };
  requestId: string;
}
