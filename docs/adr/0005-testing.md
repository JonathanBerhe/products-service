# 0005. Tests: unit, integration, e2e and load

Date: 2026-12-04. Status: Accepted.

## Context

The most important behavior lives in MySQL: atomic stock updates, unique tokens, constraints and decimals. Mocks and SQLite cannot prove it. The Docker image keeps only the files that the build traces, so only the image can prove that no file is missing.

## Decision

Each test layer has the name of what it runs against. The file suffix carries the name.

| Layer       | Files                               | Runs against                                          | Command                    |
| ----------- | ----------------------------------- | ----------------------------------------------------- | -------------------------- |
| unit        | `src/**/*.unit.ts`                  | Nothing external                                      | `npm test`                 |
| integration | `test/integration/*.integration.ts` | The real `AppModule` with MySQL 8.4 in Testcontainers | `npm run test:integration` |
| e2e         | `test/e2e/*.e2e.ts`                 | The running Docker image                              | `npm run test:e2e`         |
| load        | `test/load/products.load.ts`        | The running Docker image, with k6                     | `npm run test:load`        |

- Vitest runs the first three layers. `npm run test:cov` merges the unit and integration coverage and applies the thresholds.
- A unit test does not repeat what an integration test proves.
- k6 sends requests at fixed rates, so a slow API cannot slow the load down. The load test does not run in CI, because shared runners have unstable timing.

## Consequences

- The integration tests need Docker. CI runs the e2e tests after the image build.
- `nest g` creates no `*.spec.ts` files (`generateOptions.spec: false`). Add the `*.unit.ts` file yourself.
- [docs/operations.md](../operations.md#measured-capacity) records the baseline of the load test.
