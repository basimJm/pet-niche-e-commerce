import type { CustomerComponents } from '@niche/api-client';
import type { MockScenario } from '@niche/api-client/mocks';
import { MOCK_PHONE, seedAddresses, seedNotifications, seedOrders } from './fixtures-shop';

type S = CustomerComponents['schemas'];

export interface MockState {
  /** The phone whose refresh cookie the browser holds; null means signed out. */
  currentPhone: string | null;
  customers: Record<string, S['CustomerProfile']>;
  addresses: S['CustomerAddress'][];
  cart: { productId: string; variantId: string; quantity: number }[];
  wishlist: string[];
  orders: S['CustomerOrder'][];
  notifications: S['CustomerNotification'][];
  reviews: S['CustomerOwnReview'][];
  recent: S['CustomerRecentSearch'][];
  idempotency: Record<string, { fingerprint: string; orderId: string }>;
  counter: number;
}

const KEY = 'niche-mock-state';
const SCENARIO_KEY = 'niche-mock-scenario';

export const seedState = (empty = false): MockState => ({
  currentPhone: null,
  customers: { [MOCK_PHONE]: { id: 'mock-customer-1', phone: MOCK_PHONE, firstName: 'Omar', lastName: 'Haddad', createdAt: '2026-01-01T10:00:00.000Z' } },
  addresses: empty ? [] : seedAddresses(),
  cart: [],
  wishlist: empty ? [] : ['mock-product-2'],
  orders: empty ? [] : seedOrders(),
  notifications: empty ? [] : seedNotifications(),
  reviews: empty ? [] : [{ id: 'mock-my-review-1', productId: 'mock-product-1', rating: 4, comment: 'Solid food.', hidden: false, createdAt: '2026-12-11T10:00:00.000Z', editedAt: null }],
  recent: empty ? [] : [{ id: 'mock-recent-1', query: 'dog food', searchedAt: '2026-12-20T10:00:00.000Z' }],
  idempotency: {},
  counter: 100,
});

let memory: MockState | null = null;
const storage = (): Storage | null => (typeof window === 'undefined' ? null : window.sessionStorage);

/** In the browser the state survives reloads (like a real backend would); on the server it lives in memory. */
export function getState(): MockState {
  const store = storage();
  if (store) {
    const raw = store.getItem(KEY);
    if (raw) return JSON.parse(raw) as MockState;
    const fresh = seedState(browserScenario() === 'empty');
    store.setItem(KEY, JSON.stringify(fresh));
    return fresh;
  }
  memory ??= seedState();
  return memory;
}

export function saveState(state: MockState): void {
  const store = storage();
  if (store) store.setItem(KEY, JSON.stringify(state));
  else memory = state;
}

export function resetState(): void {
  memory = null;
  storage()?.removeItem(KEY);
}

/** Runs a change on the state and saves it. */
export function mutate<T>(change: (state: MockState) => T): T {
  const state = getState();
  const result = change(state);
  saveState(state);
  return result;
}

const SCENARIOS: MockScenario[] = ['ok', 'empty', 'error', 'slow'];

/** Browser scenario: `?mock=empty|error|slow|ok` on any URL is remembered for the tab; default `ok`. */
export function browserScenario(): MockScenario {
  const store = storage();
  if (!store) return 'ok';
  const asked = new URLSearchParams(window.location.search).get('mock');
  if (asked && (SCENARIOS as string[]).includes(asked)) store.setItem(SCENARIO_KEY, asked);
  const saved = store.getItem(SCENARIO_KEY);
  return (SCENARIOS as string[]).includes(saved ?? '') ? (saved as MockScenario) : 'ok';
}
