import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { nav, router } from './src/testing/navigation';
import { trackRequest } from './src/testing/pending';

vi.mock('next/navigation', () => import('./src/testing/navigation'));

// Counts the mock loader and every mock request as pending work, so `flush` can wait for them instead of guessing a delay.
vi.mock('./src/infrastructure/mock-loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./src/infrastructure/mock-loader')>();
  return {
    loadMockFetch: async (scenario?: Parameters<typeof actual.loadMockFetch>[0]) => {
      const fetchImpl = await trackRequest(actual.loadMockFetch(scenario));
      return fetchImpl ? ((input, init) => trackRequest(fetchImpl(input, init))) : fetchImpl;
    },
  } as typeof actual;
});

// jsdom has neither; the Reveal component from @niche/ui needs both.
Object.assign(globalThis, {
  matchMedia: (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }),
  IntersectionObserver: class {
    observe() {}
    disconnect() {}
    unobserve() {}
  },
});

beforeEach(() => {
  nav.pathname = '/en';
  nav.params = {};
  for (const fn of Object.values(router)) fn.mockClear();
});

afterEach(cleanup);
