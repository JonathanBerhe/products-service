import { defineConfig } from 'vitest/config';

/**
 * E2E tests against a running instance (by default the Docker image of `npm run stack:up`).
 * A separate configuration keeps them out of `npm test` and `npm run test:cov`.
 *
 *   npm run test:e2e
 *   npm run test:e2e:tracing
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    root: './',
    include: ['test/e2e/**/*.e2e.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
