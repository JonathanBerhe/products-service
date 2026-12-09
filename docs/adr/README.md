# Architecture decision records

An architecture decision record (ADR) describes one important decision: its context, the decision and its consequences. Each ADR is short and follows the plain English rules of the docs.

| ADR                                     | Title                                                                  | Status   |
| --------------------------------------- | ---------------------------------------------------------------------- | -------- |
| [0001](0001-code-structure.md)          | Platform and code structure: Node.js 26, NestJS 12, four layers        | Accepted |
| [0002](0002-data-and-stock-updates.md)  | Data: migrations, atomic stock updates, integer money and offset pages | Accepted |
| [0003](0003-api-errors-and-security.md) | API errors and security: Problem Details, JWT scopes and a rate limit  | Accepted |
| [0004](0004-observability.md)           | Observability: pino, Prometheus and OpenTelemetry                      | Accepted |
| [0005](0005-testing.md)                 | Tests: unit, integration, e2e and load                                 | Accepted |

To add a decision, copy the structure of an existing ADR, take the next number and add a row above. Do not edit an accepted ADR. A new ADR replaces an old one and links to it.
