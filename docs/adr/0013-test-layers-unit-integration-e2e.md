# 0013. Test layers: unit, integration and e2e

Date: 2026-12-04. Status: Accepted. Replaces the test layer names of [ADR 0012](0012-testing-with-vitest-and-testcontainers.md).

## Context

The test file names did not say what each test runs against. The `*.e2e-spec.ts` tests booted the application in-process with a real MySQL. The test pyramid calls such tests integration tests, and one of them made no HTTP request at all. The tests against the running Docker image, the only black-box tests of the deployed artifact, were called image tests.

## Decision

Each layer is named after what it runs against. The file suffix carries the name, without the word "spec".

| Layer       | Files                                | Runs against                                                       | Command                                        |
| ----------- | ------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------- |
| unit        | `src/**/*.unit.ts`, next to the code | Nothing external: mocks and pure functions                         | `npm test`                                     |
| integration | `test/integration/*.integration.ts`  | The application or the database code, with MySQL in Testcontainers | `npm run test:integration`                     |
| e2e         | `test/e2e/*.e2e.ts`                  | The running Docker image, over HTTP                                | `npm run test:e2e`, `npm run test:e2e:tracing` |

`nest-cli.json` sets `generateOptions.spec` to false. Without it, `nest g` creates `*.spec.ts` files, which Vitest does not run.

## Consequences

- `npm run test:cov` runs the unit and integration layers and applies the coverage thresholds to both. The e2e layer needs the Compose stack, and the CI container job runs it after the image build.
- If you add code with `nest g`, add its `*.unit.ts` file yourself.
- ADRs 0003 to 0007 and 0012 say "e2e" for what is now the integration layer.
