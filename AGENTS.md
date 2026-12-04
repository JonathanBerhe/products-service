# AGENTS.md

Guide for coding agents and new contributors. Read it before you change the code.

## What this is

`products-service`: a NestJS 12 REST API that manages the `products` table of the `ecommerce` MySQL database through Sequelize 6. ES modules, TypeScript 6, Node.js 26. See [README.md](README.md) for the overview and [docs/architecture.md](docs/architecture.md) for the design.

## Commands

| Task                                                | Command                                                                 |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| Install                                             | `npm ci`                                                                |
| Local configuration and dev keys                    | `npm run setup`                                                         |
| Full stack (MySQL, migrations, API)                 | `npm run stack:up`                                                      |
| API with hot reload                                 | `docker compose up -d --wait mysql migrate`, then `npm run start:dev`   |
| Unit tests                                          | `npm test`                                                              |
| Integration tests (Docker must run)                 | `npm run test:integration`                                              |
| E2E tests (after `npm run stack:up`)                | `npm run test:e2e`, then `npm run test:e2e:tracing`                     |
| Load test with k6 (after `npm run stack:up`)        | `npm run test:load` (`LOAD_SCALE=2` doubles the arrival rates)          |
| Unit and integration tests with coverage thresholds | `npm run test:cov`                                                      |
| Lint, types, format                                 | `npm run lint`, `npm run typecheck`, `npm run format`                   |
| After an API change                                 | `npm run openapi:generate`, then commit `docs/openapi.json`             |
| After a dependency change                           | `npm run stack:up`, `npm run test:e2e`, then `npm run test:e2e:tracing` |
| Access token for manual tests                       | `TOKEN=$(npm run -s dev:token)`                                         |

Before you finish a change, run `npm run lint`, `npm run typecheck` and `npm run test:cov`. CI runs the same commands.

## Rules of this code base

- ES modules: relative imports end in `.js`. Use `import.meta.dirname`, not `__dirname`.
- One Node version everywhere: `.nvmrc`, `NODE_VERSION` in the Dockerfile and the Node of the runtime image must match. If a Dependabot digest update changes the Node of the image, update the other two.
- Tests use Vitest: `vi.fn()`, never `jest.fn()`. Three layers, named by file suffix: unit tests next to the code as `*.unit.ts`, integration tests in `test/integration/` as `*.integration.ts` (real MySQL in Testcontainers), and e2e tests in `test/e2e/` as `*.e2e.ts` (the running Docker image, with their own config `vitest.e2e.config.ts`). `npm test` and `npm run test:cov` never need a running stack. `nest g` creates no test files (`generateOptions.spec: false`): add the `*.unit.ts` file yourself.
- Never run the app with `tsx`: it emits no decorator metadata, so dependency injection breaks. `tsx` is only for `scripts/` and the database commands.
- Layers (ADR 0001): `domain/` (models, repository interfaces, errors), `application/` (services with the business logic), `infrastructure/` (Sequelize, auth, logging, metrics, telemetry), `presentation/` (controllers, DTOs, HTTP pipeline). Put a new file in the folder of its feature inside its layer.
- Imports go one way: `domain/` imports no other folder, `shared/` only `domain/`, `application/` only `domain/` and `shared/`, `infrastructure/` also `config/`, `presentation/` everything except `infrastructure/`. `*.module.ts` files can wire any layer. `src/architecture.unit.ts` fails on an import against this rule.
- Only the infrastructure layer touches Sequelize. The other layers work with the plain `Product` model of the domain. A new repository gets an interface and a token in `domain/repositories/`, and `InfrastructureModule` binds the token to the implementation.
- Expected business failures extend `DomainError` (`src/domain/errors/domain.error.ts`) with a stable `code` and a `kind`. Never throw `HttpException` from the domain layer. `ProblemDetailsFilter` maps errors to HTTP.
- Every error code goes into [docs/errors.md](docs/errors.md).
- DTOs: put the basic type validator closest to the property (bottom), range and format rules above it. The pipe reports the first failure per field.
- Schema changes: add a new migration in `src/infrastructure/db/migrations` and list it at the end of `index.ts`. Never edit an applied migration. Never turn on `synchronize`.
- Money stays a decimal string end to end. Never convert a price to a JavaScript number.
- Configuration: add a variable to `src/config/env.validation.ts` (with its type and default), map it in `configuration.ts`, and document it in the README table and `.env.example`.
- Every route needs `@Can(ProductPolicy, ...)` or `@Public()`. The authorization guard denies the others.
- The image keeps only the dependency files that `@vercel/nft` traces from `dist/` (`scripts/build-standalone.ts`). If a dependency loads a module by a computed name, or reads its own files from disk, add it to `TRACE_ALSO` or `COPY_WHOLE` there, and run `npm run test:e2e` and `npm run test:e2e:tracing`. A local `build/` cannot prove the trace: inside the repository, Node also finds the packages that the trace left out.
- New service or repository methods get `@Traced()`.
- No secrets in code, tests or logs. The dev key pair lives in `.dev/` and is ignored by git.

## Writing style

- No em dashes, in code comments or docs. Use a period, a comma, parentheses or a colon.
- Docs follow plain English: short sentences, active voice, condition before command. For obligations and possibilities, use only "must", "can" and "will".
- Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`). commitlint enforces it.

## Where things are

| Path                        | Content                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `src/domain/`               | Models, repository interfaces with their tokens, domain errors, money and pages.      |
| `src/application/products/` | `ProductsService` (business logic), business metrics, the application module.         |
| `src/infrastructure/db/`    | Sequelize module, entities, mappers, repositories, migrations, migrate and seed.      |
| `src/infrastructure/`       | Also token verification, logger, metrics registry, telemetry, `InfrastructureModule`. |
| `src/presentation/rest/`    | Controllers, request and response DTOs and policies, one folder per resource.         |
| `src/presentation/http/`    | HTTP setup (`configure-app.ts`), Problem Details filter, validation pipe, OpenAPI.    |
| `src/shared/`               | `@Traced()`, request ids, the principal, the metrics registry token, app info.        |
| `src/config/`               | Environment validation and the typed configuration.                                   |
| `test/setup/`               | Testcontainers MySQL and the test environment.                                        |
| `test/integration/`         | Integration tests against MySQL in Testcontainers (`npm run test:integration`).       |
| `test/e2e/`                 | E2E tests against the running Docker image (`npm run test:e2e`).                      |
| `test/load/`                | k6 load test against the running Docker image (`npm run test:load`).                  |
| `docs/adr/`                 | Architecture decisions. Add one for each significant choice.                          |
