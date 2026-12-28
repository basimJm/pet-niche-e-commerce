import { defineConfig } from 'vitest/config';

// Lighthouse budgets and the security checks run against the production mock build (`pnpm build:mock` first).
export default defineConfig({ test: { environment: 'node', include: ['perf/**/*.test.ts'], testTimeout: 180_000, hookTimeout: 120_000, fileParallelism: false } });
