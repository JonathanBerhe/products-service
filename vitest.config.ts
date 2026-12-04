import { defineConfig } from 'vitest/config';

/**
 * Three projects: unit (`*.unit.ts` next to the code, no I/O), integration (test/integration, MySQL
 * in Testcontainers) and e2e (test/e2e, a running instance such as the image of `npm run stack:up`).
 * `npm run test:cov` merges the coverage of unit and integration. Each script selects its projects.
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
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['test/e2e/**/*.e2e.ts'],
          fileParallelism: false,
          hookTimeout: 30_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
