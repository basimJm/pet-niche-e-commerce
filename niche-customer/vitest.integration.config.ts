import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Integration tests talk to a real, seeded dev backend. They run only with BACKEND_URL set (pnpm test:integration).
const backend = process.env.BACKEND_URL ?? '';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'node',
    globals: true,
    include: ['integration/**/*.test.ts'],
    setupFiles: ['./integration/setup.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
    env: { NEXT_PUBLIC_APP_ENV: 'dev', NEXT_PUBLIC_API_BASE_URL: backend, NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' },
  },
});
