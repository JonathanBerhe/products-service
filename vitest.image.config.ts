import { defineConfig } from 'vitest/config';

/**
 * Image tests: they run against an instance that is already running (by default the image that
 * `npm run stack:up` starts), not against the sources. A separate config keeps them out of
 * `npm test` and `npm run test:cov`, which need no running stack.
 *
 *   npm run test:image
 *   npm run test:image:tracing
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    root: './',
    include: ['test/image/**/*.image-spec.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
