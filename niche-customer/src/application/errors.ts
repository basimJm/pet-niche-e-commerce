import { ApiError, NetworkError, type Locale } from '@niche/core';
import { messages, translate, type MessageKey } from '@/i18n';

/** A customer-facing sentence for any thrown value. Unknown API codes fall back to the generic message. */
export function errorMessage(locale: Locale, error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429 && !(error.code in messages.en.errors)) return translate(locale, 'states.rateLimited');
    if (error.code in messages.en.errors) return translate(locale, `errors.${error.code}` as MessageKey);
    return translate(locale, 'errors.UNKNOWN');
  }
  if (error instanceof NetworkError) return translate(locale, 'states.network');
  return translate(locale, 'errors.UNKNOWN');
}

export const isApiError = (error: unknown, code: string): boolean => error instanceof ApiError && error.code === code;
export const isUnavailable = (error: unknown): boolean => error instanceof ApiError && error.status === 503;
export const isNotFound = (error: unknown): boolean => error instanceof ApiError && error.status === 404;
export const isUnauthorized = (error: unknown): boolean => error instanceof ApiError && error.status === 401;
