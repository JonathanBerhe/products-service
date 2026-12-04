import { defineConfig } from 'vitest/config';

/**
 * Unit tests (`*.unit.ts` next to the code, no I/O) and integration tests (test/integration, MySQL
 * in Testcontainers). `npm run test:cov` merges their coverage. E2E: vitest.e2e.config.ts.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.unit.ts',
        'src/main.ts',
        'src/instrumentation.ts',
        'src/healthcheck.ts',
        'src/infrastructure/db/cli/**',
        'src/infrastructure/db/migrations/index.ts',
        'src/presentation/http/openapi/generate-openapi.ts',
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
          include: ['src/**/*.unit.ts'],
          setupFiles: ['./test/setup/unit.setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['test/integration/**/*.integration.ts'],
          globalSetup: ['./test/setup/mysql.global-setup.ts'],
          setupFiles: ['./test/setup/integration.setup.ts'],
          // The files share one database, so they run one after the other.
          fileParallelism: false,
          hookTimeout: 180_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
