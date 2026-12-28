import { vi } from 'vitest';

/** A controllable stand-in for next/navigation, installed globally by vitest.setup.ts. */
export const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), forward: vi.fn() };
export const nav = { pathname: '/en', params: {} as Record<string, string> };

export const useRouter = () => router;
export const usePathname = () => nav.pathname;
export const useParams = () => nav.params;
export const notFound = () => {
  throw new Error('NEXT_NOT_FOUND');
};
