import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Runs against a real seeded dev backend: BACKEND_URL, ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD come from the environment.
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: { environment: 'node', include: ['integration/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 30_000, fileParallelism: false },
});
