import { NetworkError } from '@niche/core';
import type { Locale } from '@niche/core';
import type { Session } from './session';

export interface TransportOptions {
  baseUrl: string;
  timeoutMs: number;
  getLocale: () => Locale;
  session?: Session;
  /** Replaced by the mock adapter in the `mock` environment and by fakes in tests. */
  fetchImpl?: typeof fetch;
  /** Extra fetch options on every call, e.g. Next.js `cache` and `next: { revalidate, tags }`. */
  init?: RequestInit;
}

/** Builds the `fetch` used by every API call: language, bearer token, cookies, timeout and one refresh-and-retry on 401. */
export function createTransport(options: TransportOptions): typeof fetch {
  const base = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  const send = async (request: Request, token: string | null): Promise<Response> => {
    const headers = new Headers(request.headers);
    headers.set('Accept-Language', options.getLocale());
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const signal = AbortSignal.timeout(options.timeoutMs);
    try {
      return await base(new Request(request, { headers, credentials: 'include', signal }), options.init);
    } catch {
      throw new NetworkError();
    }
  };

  return async (input, init) => {
    const request = new Request(input, init);
    const retry = request.clone();
    const { session } = options;
    const response = await send(request, session?.getToken() ?? null);
    if (response.status !== 401 || !session || session.getToken() === null) return response;

    const next = await session.refresh();
    return next === null ? response : send(retry, next);
  };
}
