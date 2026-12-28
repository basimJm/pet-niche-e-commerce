import type { CustomerComponents } from '@niche/api-client';
import { failure, json, ok, type MockContext } from '@niche/api-client/mocks';
import { getState } from './state';

export type S = CustomerComponents['schemas'];
export const ACCESS_TOKEN = 'mock-access-token';

export const created = (data: unknown, meta?: unknown) => json({ success: true, data, meta: meta ?? {}, message: 'OK' }, 201);

export const validation = (field: string, message = `${field} is not valid.`) =>
  failure(422, 'VALIDATION_FAILED', 'Some of the submitted data is not valid.', [{ field, rule: 'invalid', message }]);

export const notFound = (what = 'Resource') => failure(404, 'RESOURCE_NOT_FOUND', `${what} not found`);

export const unauthenticated = () => failure(401, 'UNAUTHENTICATED', 'Please sign in.');

/** Paginates a list with the contract meta; `extra` adds endpoint specific meta fields. */
export function paged<T>(items: T[], query: URLSearchParams, extra: Record<string, unknown> = {}, defaultLimit = 20): Response {
  const pageNumber = Math.max(1, Number(query.get('page')) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.get('limit')) || defaultLimit));
  const start = (pageNumber - 1) * limit;
  return ok(items.slice(start, start + limit), { page: pageNumber, limit, total: items.length, totalPages: Math.ceil(items.length / limit), ...extra });
}

export const isSignedIn = (request: Request): boolean => request.headers.get('authorization') === `Bearer ${ACCESS_TOKEN}` && getState().currentPhone !== null;

type Handler = (context: MockContext) => Response | Promise<Response>;

/** Customer-only routes answer 401 without the in-memory bearer token. */
export const authed =
  (handler: Handler): Handler =>
  (context) =>
    isSignedIn(context.request) ? handler(context) : unauthenticated();

export const currentCustomer = (): S['CustomerProfile'] => {
  const state = getState();
  return state.customers[state.currentPhone as string] as S['CustomerProfile'];
};

export const emptyScenario = (context: MockContext) => context.scenario === 'empty';
