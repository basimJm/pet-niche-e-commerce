import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { navigationMock } from './src/testing/navigation';

vi.mock('next/navigation', () => ({
  usePathname: () => navigationMock.pathname,
  useRouter: () => navigationMock.router,
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  cleanup();
  navigationMock.reset();
});
