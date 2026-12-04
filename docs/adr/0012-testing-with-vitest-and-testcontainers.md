# 0012. Vitest, and e2e tests against real MySQL with Testcontainers

Date: 2026-12-04. Status: Accepted. The test layer names are replaced by [ADR 0013](0013-test-layers-unit-integration-e2e.md).

## Context

The behavior that matters most (atomic stock updates, unique tokens, constraints, decimals, transactions) lives in MySQL. SQLite or mocks cannot prove it: their locking, collations and decimal handling differ.

## Decision

- Unit tests (`src/**/*.spec.ts`) cover the logic without I/O: service rules with a mocked repository, DTO validation through the real `ValidationPipe`, the error filter, configuration, auth mapping, tracing.
- End-to-end tests (`test/**/*.e2e-spec.ts`) start MySQL 8.4 once with Testcontainers, apply the real migrations, and boot the real `AppModule` with the production HTTP setup. They cover the API contract, auth attacks, concurrency, platform behavior and the schema.
- One Vitest configuration with two projects. `npm run test:cov` runs both and applies the coverage thresholds to the merged result.

## Consequences

- The e2e tests need Docker. They run in about 10 seconds, and GitHub Actions runners provide Docker.
- Coverage measures what the whole suite proves. There is no mock-heavy unit test for code whose only meaning is its SQL.
