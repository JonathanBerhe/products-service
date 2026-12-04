import { defineConfig } from 'vitest/config';

/**
 * Two projects:
 * - unit: fast, no I/O, next to the code as `*.spec.ts`
 * - e2e:  the real AppModule against MySQL 8.4 started by Testcontainers (needs Docker)
 *
 * `npm run test:cov` runs both and merges their coverage, so the thresholds measure what the
 * whole suite proves, without mock-heavy unit tests for code that only makes sense against MySQL.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        'src/main.ts',
        'src/instrumentation.ts',
        'src/healthcheck.ts',
        'src/database/cli/**',
        'src/database/migrations/index.ts',
        'src/openapi/generate-openapi.ts',
      ],
      reporter: ['text-summary', 'html', 'lcov'],
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 80,
        statements: 90,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          setupFiles: ['./test/setup/unit.setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['test/**/*.e2e-spec.ts'],
          globalSetup: ['./test/setup/mysql.global-setup.ts'],
          setupFiles: ['./test/setup/e2e.setup.ts'],
          // The files share one database, so they run one after the other.
          fileParallelism: false,
          hookTimeout: 180_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
