import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    env: { NEXT_PUBLIC_APP_ENV: 'mock', NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      // src/app/** is thin Next.js route glue (layouts, pages, metadata). It has no logic of its own and is
      // exercised end to end by the Playwright suite in e2e/. Everything it calls is covered here.
      exclude: ['src/**/*.test.*', 'src/app/**'],
      thresholds: { lines: 100, functions: 100, branches: 100, statements: 100 },
    },
  },
});
