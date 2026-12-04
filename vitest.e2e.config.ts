import { defineConfig } from 'vitest/config';

/**
 * E2E tests: they run against an instance that is already running (by default the Docker image
 * that `npm run stack:up` starts), not against the sources. A separate config keeps them out of
 * `npm test` and `npm run test:cov`, which need no running stack.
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
