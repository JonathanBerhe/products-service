# AGENTS.md

Guide for coding agents and new contributors. Read it before you change the code.

## What this is

`products-service`: a NestJS 12 REST API that manages the `products` table of the `ecommerce` MySQL database through Sequelize 6. ES modules, TypeScript 6, Node.js 24. See [README.md](README.md) for the overview and [docs/architecture.md](docs/architecture.md) for the design.

## Commands

| Task                                | Command                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Install                             | `npm ci`                                                                    |
| Local configuration and dev keys    | `npm run setup`                                                             |
| Full stack (MySQL, migrations, API) | `npm run stack:up`                                                          |
| API with hot reload                 | `docker compose up -d --wait mysql migrate`, then `npm run start:dev`       |
| Unit tests                          | `npm test`                                                                  |
| E2E tests (Docker must run)         | `npm run test:e2e`                                                          |
| All tests with coverage thresholds  | `npm run test:cov`                                                          |
| Lint, types, format                 | `npm run lint`, `npm run typecheck`, `npm run format`                       |
| After an API change                 | `npm run openapi:generate`, then commit `docs/openapi.json`                 |
| After a dependency change           | `npm run stack:up`, `npm run test:image`, then `npm run test:image:tracing` |
| Access token for manual tests       | `TOKEN=$(npm run -s dev:token)`                                             |

Before you finish a change, run `npm run lint`, `npm run typecheck` and `npm run test:cov`. CI runs the same commands.

## Rules of this code base

- ES modules: relative imports end in `.js`. Use `import.meta.dirname`, not `__dirname`.
- Tests use Vitest: `vi.fn()`, never `jest.fn()`. Unit tests sit next to the code as `*.spec.ts`. E2E tests are in `test/` as `*.e2e-spec.ts`. Tests of the running Docker image are in `test/image/` as `*.image-spec.ts`, with their own config (`vitest.image.config.ts`), so `npm test` and `npm run test:cov` never need a running stack.
- Never run the app with `tsx`: it emits no decorator metadata, so dependency injection breaks. `tsx` is only for `scripts/` and the database commands.
- Only `ProductsRepository` touches the Sequelize model. Services and controllers work with plain `ProductRecord` objects.
- Expected business failures extend `DomainError` (`src/common/errors/domain.error.ts`) with a stable `code` and a `kind`. Never throw `HttpException` from the domain layer. `ProblemDetailsFilter` maps errors to HTTP.
- Every error code goes into [docs/errors.md](docs/errors.md).
- DTOs: put the basic type validator closest to the property (bottom), range and format rules above it. The pipe reports the first failure per field.
- Schema changes: add a new migration in `src/database/migrations` and list it at the end of `index.ts`. Never edit an applied migration. Never turn on `synchronize`.
- Money stays a decimal string end to end. Never convert a price to a JavaScript number.
- Configuration: add a variable to `src/config/env.validation.ts` (with its type and default), map it in `configuration.ts`, and document it in the README table and `.env.example`.
- Every route needs `@Can(ProductPolicy, ...)` or `@Public()`. The authorization guard denies the others.
- The image keeps only the dependency files that `@vercel/nft` traces from `dist/` (`scripts/build-standalone.ts`). If a dependency loads a module by a computed name, or reads its own files from disk, add it to `TRACE_ALSO` or `COPY_WHOLE` there, and run `npm run test:image` and `npm run test:image:tracing`. A local `build/` cannot prove the trace: inside the repository, Node also finds the packages that the trace left out.
- New service or repository methods get `@Traced()`.
- No secrets in code, tests or logs. The dev key pair lives in `.dev/` and is ignored by git.

## Writing style

- No em dashes, in code comments or docs. Use a period, a comma, parentheses or a colon.
- Docs follow plain English: short sentences, active voice, condition before command. For obligations and possibilities, use only "must", "can" and "will".
- Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`). commitlint enforces it.

## Where things are

| Path                             | Content                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| `src/products/`                  | Controller, service, repository, model, policy, DTOs, errors, business metrics.       |
| `src/common/`                    | Problem Details filter, validation pipe, pagination, money, `@Traced()`, request ids. |
| `src/config/`                    | Environment validation and the typed configuration.                                   |
| `src/database/`                  | Sequelize module, migrations, migrate and seed commands, pool metrics.                |
| `src/bootstrap/configure-app.ts` | HTTP setup shared by `main.ts` and the e2e tests.                                     |
| `test/setup/`                    | Testcontainers MySQL and the test environment.                                        |
| `test/image/`                    | Tests against the running Docker image (`npm run test:image`).                        |
| `docs/adr/`                      | Architecture decisions. Add one for each significant choice.                          |
