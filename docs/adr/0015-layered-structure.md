# 0015. Layered structure: domain, application, infrastructure, presentation

Date: 2026-12-04. Status: Accepted. Renames the classes and paths that ADR 0003 and ADR 0004 name.

## Context

The code was grouped by technical topic. `src/products` held the controller, the service, the repository, the Sequelize model and the DTOs, and `src/common` held helpers of every kind. No folder boundary kept the business logic away from HTTP and SQL, and the repository imported its sort types from a request DTO.

A common layered layout uses four layers: `domain`, `application`, `infrastructure` and `presentation`, with one folder per feature inside each layer.

## Decision

- Each layer is a folder of `src/`, with one folder per feature inside it:
  - `domain/`: models (`Product`), repository interfaces with their injection tokens, domain errors.
  - `application/`: services with the business logic, and the business metrics.
  - `infrastructure/`: Sequelize entities, mappers and repositories, migrations, token verification, logger, metrics registry, telemetry. `InfrastructureModule` binds each repository token to its implementation.
  - `presentation/`: REST controllers with their request and response DTOs and policies (`rest/`), and the HTTP pipeline (`http/`).
- Two folders sit outside the layers: `config/` (validated configuration) and `shared/` (helpers without business rules, for example `@Traced()`).
- Imports go one way. `domain/` imports no other folder. `shared/` imports only `domain/`. `application/` imports `domain/` and `shared/`. `infrastructure/` imports `domain/`, `shared/` and `config/`. `presentation/` imports all of these except `infrastructure/`.
- Nest modules (`*.module.ts`) are wiring and can import any layer: `ProductsApplicationModule` imports `InfrastructureModule`.
- The unit test `src/architecture.unit.ts` fails on an import against this rule, and on a new folder at the root of `src/`.
- The business logic stays in application services. The domain layer has models and rules, but no services, until a rule is shared by several services.

## Consequences

- `ProductsService` depends on `IProductsRepository`, not on Sequelize. Its unit tests mock the interface through `PRODUCTS_REPOSITORY_TOKEN`.
- ADR 0003: the Sequelize model `Product` is now `ProductEntity` in `src/infrastructure/db/entities/`. The plain record `ProductRecord` is now the domain model `Product`, and `toProduct()` in `src/infrastructure/db/mappers/` creates it.
- ADR 0004: the migrations are in `src/infrastructure/db/migrations`.
- The migrate and seed commands of the image moved to `dist/infrastructure/db/cli/migrate.js` and `seed.js`. The entry points `dist/main.js`, `dist/instrumentation.js` and `dist/healthcheck.js` did not change.
- A second feature adds one folder in each layer that it needs, for example `application/orders/` and `presentation/rest/orders/`.
