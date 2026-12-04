# Architecture decision records

An architecture decision record (ADR) describes one important decision: its context, the decision, and its consequences. ADRs are never edited after acceptance. A new ADR replaces an old one and links to it.

| ADR                                                    | Title                                                                | Status   |
| ------------------------------------------------------ | -------------------------------------------------------------------- | -------- |
| [0001](0001-record-architecture-decisions.md)          | Record architecture decisions                                        | Accepted |
| [0002](0002-nestjs-12-esm-and-typescript-6.md)         | NestJS 12 with ES modules and TypeScript 6                           | Accepted |
| [0003](0003-sequelize-integration-and-repository.md)   | Sequelize through @nestjs/sequelize, behind a repository             | Accepted |
| [0004](0004-schema-migrations-with-umzug.md)           | Schema changes only through migrations, run by a separate process    | Accepted |
| [0005](0005-atomic-stock-updates.md)                   | Atomic stock updates with a conditional UPDATE                       | Accepted |
| [0006](0006-errors-as-problem-details.md)              | Errors as RFC 9457 Problem Details with stable codes                 | Accepted |
| [0007](0007-jwt-resource-server-with-scopes.md)        | OAuth 2.0 resource server with RS256 JWTs and scopes                 | Accepted |
| [0008](0008-rate-limiting.md)                          | In-process rate limiting before authentication                       | Accepted |
| [0009](0009-money-as-decimal-strings.md)               | Money as exact decimal strings                                       | Accepted |
| [0010](0010-offset-pagination.md)                      | Offset pagination with limits                                        | Accepted |
| [0011](0011-observability-stack.md)                    | pino, Prometheus and OpenTelemetry for observability                 | Accepted |
| [0012](0012-testing-with-vitest-and-testcontainers.md) | Vitest, and e2e tests against real MySQL with Testcontainers         | Accepted |
| [0013](0013-test-layers-unit-integration-e2e.md)       | Test layers: unit, integration and e2e                               | Accepted |
| [0014](0014-load-testing-with-k6.md)                   | Load tests with k6 against the Docker image                          | Accepted |
| [0015](0015-layered-structure.md)                      | Layered structure: domain, application, infrastructure, presentation | Accepted |

To add a decision, copy the structure of an existing ADR, take the next number, and add a row above.
