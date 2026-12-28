import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { nav, router } from './src/testing/navigation';

vi.mock('next/navigation', () => import('./src/testing/navigation'));

beforeEach(() => {
  nav.pathname = '/en';
  nav.params = {};
  for (const fn of Object.values(router)) fn.mockClear();
});

afterEach(cleanup);
