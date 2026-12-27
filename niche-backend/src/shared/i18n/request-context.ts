import { AsyncLocalStorage } from 'node:async_hooks';
import type { Language } from '../domain/language.js';

export interface RequestStore {
  requestId: string;
  language: Language;
}

/** Per-request data available anywhere without request-scoped providers. */
export const requestContext = new AsyncLocalStorage<RequestStore>();

export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function currentLanguage(): Language | undefined {
  return requestContext.getStore()?.language;
}
