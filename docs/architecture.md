# Architecture

This document describes how the service is built: its layers, the path of a request, the data model and the main design choices. The [ADRs](adr/README.md) record why each choice was made.

## Context

```mermaid
flowchart LR
  client[Client application] -- "HTTPS, Bearer JWT" --> lb[Load balancer]
  lb --> api[products-service]
  idp[Identity provider] -. "issues tokens, publishes JWKS" .-> client
  api -. "fetches signing keys (JWKS)" .-> idp
  api -- "SQL over TLS" --> db[(MySQL 26.10: ecommerce.products)]
  prom[Prometheus] -- "scrapes /metrics" --> api
  api -- "OTLP traces" --> otel[Jaeger or OTel collector]
```

The service owns the `products` table and nothing else. Other services read and change products through its API, never through the database. The identity provider owns users and issues the access tokens. The service only makes sure that they are valid.

## Layers

The code has four layers. Each layer is a folder of `src/`, with one folder per feature inside it. [ADR 0001](adr/0001-code-structure.md) records the decision.

```mermaid
flowchart TB
  subgraph presentation [presentation]
    mw[Middleware: request id, metrics, Helmet, CORS, JSON parser, access log]
    guards[Global guards: rate limit, then authentication, then authorization]
    pipe[ValidationPipe: request DTOs with class-validator]
    ctrl[ProductsController]
    filter[ProblemDetailsFilter]
  end
  subgraph application [application]
    svc[ProductsService]
  end
  subgraph domain [domain]
    model[Product model]
    port[IProductsRepository]
    errors[Domain errors: not found, conflict, rule violation]
  end
  subgraph infrastructure [infrastructure]
    repo[ProductsRepository]
    entity[ProductEntity: sequelize-typescript]
  end
  mw --> guards --> pipe --> ctrl --> svc --> port
  repo -. implements .-> port
  repo --> entity
  svc -. throws .-> errors -. mapped by .-> filter
```

Each layer has one job:

| Layer          | Folder                | Contains                                                                                   | Does not know about |
| -------------- | --------------------- | ------------------------------------------------------------------------------------------ | ------------------- |
| Presentation   | `src/presentation/`   | REST controllers, request and response DTOs, policies, the HTTP pipeline                   | SQL, Sequelize      |
| Application    | `src/application/`    | Services with the business logic, business metrics                                         | HTTP, SQL           |
| Domain         | `src/domain/`         | Models, repository interfaces, domain errors                                               | Everything else     |
| Infrastructure | `src/infrastructure/` | Sequelize entities, mappers, repositories, migrations, token verification, logs, telemetry | HTTP                |

Two folders sit outside the layers. `src/config/` holds the validated configuration. `src/shared/` holds helpers without business rules: `@Traced()`, request ids, the principal and the token of the metrics registry.

The imports follow one direction:

- `domain/` imports no other folder.
- `shared/` imports only `domain/`.
- `application/` imports `domain/` and `shared/`.
- `infrastructure/` imports `domain/`, `shared/` and `config/`.
- `presentation/` imports `application/`, `domain/`, `shared/` and `config/`, never `infrastructure/`.

Nest modules (`*.module.ts`) are wiring and can import any layer. For example, `ProductsApplicationModule` imports `InfrastructureModule`, which binds `PRODUCTS_REPOSITORY_TOKEN` to `ProductsRepository`. The unit test [src/architecture.unit.ts](../src/architecture.unit.ts) fails on an import against this rule.

The repository returns plain, frozen `Product` objects (mapped by `toProduct()`), never entity instances. The service and the controller therefore cannot load data lazily or save a model by accident. Unit tests of the service mock `IProductsRepository` with plain objects.

Expected outcomes of a stock change (`not_found`, `insufficient_stock`, `limit_exceeded`) are values of a discriminated union, not exceptions. The service turns each one into a domain error, and the compiler makes sure that every case is handled.

## Request lifecycle

The path of `PATCH /api/v1/products/42/stock` with `{"delta": -3}`:

1. `requestIdMiddleware` reuses a safe `X-Request-Id` or creates a UUID, and echoes it in the response.
2. The metrics middleware starts a timer for `http_server_request_duration_seconds`.
3. Helmet adds the security headers. The JSON parser reads the body, up to `BODY_LIMIT`.
4. pino-http starts the access log entry, with the same request id.
5. `ThrottlerGuard` counts the request for the client IP. Above the limit, it answers 429.
6. `AuthenticationGuard` makes sure that the JWT is valid (through `JwtAuthProvider`) and stores the `Principal`.
7. `AuthorizationGuard` runs `ProductPolicy.write(principal)`. Without the `products:write` scope, it answers 403.
8. `ValidationPipe` turns the path and the body into `ProductIdParams` and `UpdateStockDto` instances.
9. `ProductsController.updateStock` maps the DTO to a `StockChange` and calls the service.
10. `ProductsService.updateStock` calls `ProductsRepository.adjustStock`.
11. The repository runs one conditional `UPDATE` and one `SELECT` in a transaction.
12. The controller maps the record to `ProductResponseDto`. Nest sends it as JSON.
13. On any error, `ProblemDetailsFilter` writes the `application/problem+json` response.

The guards run before validation. A caller without the right scope therefore learns nothing about the expected body.

## Concurrency: atomic stock changes

A stock change with `delta` is one statement:

```sql
UPDATE products
SET stock = stock + :delta, updatedAt = :now
WHERE id = :id AND stock >= -:delta;
```

InnoDB locks the row, evaluates the condition and writes the new value as one operation. Two orders for the last unit cannot both succeed, and no update is lost. If the statement changes no row, the repository reads the row in the same transaction to tell "not found" from "not enough stock". The integration suite runs 25 parallel orders against a stock of 10 and asserts exactly 10 successes and a final stock of 0. See [ADR 0002](adr/0002-data-and-stock-updates.md).

## Data model

The `products` table, as the migrations leave it:

| Column         | Type                                                | Rules                                                    |
| -------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `id`           | `INT UNSIGNED AUTO_INCREMENT`                       | Primary key.                                             |
| `productToken` | `VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin` | Unique (`uq_products_product_token`). Case-sensitive.    |
| `name`         | `VARCHAR(255)` utf8mb4                              | Not null.                                                |
| `priceCents`   | `BIGINT`                                            | Not null. Integer cents. `CHECK` from 0 to 999999999999. |
| `stock`        | `INT`                                               | Not null, default 0. `CHECK (stock >= 0)`.               |
| `createdAt`    | `DATETIME(3)`                                       | Set on insert, UTC.                                      |
| `updatedAt`    | `DATETIME(3)`                                       | Set on every update, UTC.                                |

The indexes `idx_products_created_at`, `idx_products_name` and `idx_products_price_cents` serve the sortable columns of the list endpoint. The column names keep the camelCase of the specification.

The database enforces the invariants too (unique token, non-negative stock, a price within its range). If a bug in the API or a manual SQL statement breaks a rule, the database refuses the write.

## Modules

| Module                                        | Responsibility                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `CoreModule`                                  | Imports `AppConfigModule`, `LoggingModule`, `MetricsModule`, `TelemetryModule` and `DatabaseModule`.          |
| `AppConfigModule`                             | Loads the environment once and makes sure that it is valid. Exposes a typed `ConfigService<AppConfig, true>`. |
| `LoggingModule`                               | pino JSON logger and access log.                                                                              |
| `MetricsModule`                               | Prometheus registry, one per app instance. Global.                                                            |
| `MetricsRestModule`                           | `GET /metrics`.                                                                                               |
| `RequestHandlingModule`                       | Global `ValidationPipe` and `ProblemDetailsFilter`, registered through DI.                                    |
| `ThrottlingModule`                            | Global rate-limit guard.                                                                                      |
| `AuthenticationModule`, `AuthorizationModule` | First-party Nest guards: authenticate the token, then apply the policy.                                       |
| `AuthModule`                                  | `JwtAuthProvider`, the resource-server credential provider.                                                   |
| `DatabaseModule`                              | `SequelizeModule.forRootAsync`, pool metrics. `synchronize` is off.                                           |
| `HealthRestModule`                            | Liveness and readiness probes (Terminus).                                                                     |
| `ProductsRestModule`                          | `ProductsController` and `ProductPolicy`. Imports `ProductsApplicationModule`.                                |
| `ProductsApplicationModule`                   | `ProductsService` and the business metrics. Exports `ProductsService`. Imports `InfrastructureModule`.        |
| `InfrastructureModule`                        | Binds the repository interfaces of the domain to their Sequelize implementations.                             |
| `TelemetryModule`                             | Flushes the OpenTelemetry SDK at shutdown.                                                                    |

The import order in `AppModule` is the order of the global guards: rate limit, authentication, authorization.

## Startup and shutdown

At startup, the service first makes sure that the configuration is valid. If a variable is invalid, the process exits with a list of the problems. Sequelize then connects, with retries. The schema is never changed at startup: a separate `migrate` container applies the migrations with a user that has DDL rights (see [ADR 0002](adr/0002-data-and-stock-updates.md)).

On `SIGTERM`, Terminus switches `/health/ready` to "shutting down" for `SHUTDOWN_GRACE_MS`. The load balancer stops sending traffic, Nest closes the HTTP server and finishes requests in progress, and Sequelize closes the pool. The OpenTelemetry SDK then sends the last spans.
