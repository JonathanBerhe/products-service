# Contributing

## Workflow

1. Create a branch from `main` with a type prefix, for example `feat/product-search` or `fix/stock-overflow`.
2. Make the change, with tests. Read [AGENTS.md](AGENTS.md) for the rules of the code base.
3. Run the checks:

   ```bash
   npm run lint && npm run typecheck && npm run test:cov
   ```

4. If the API changed, regenerate the contract and commit it:

   ```bash
   npm run openapi:generate
   ```

5. Commit with a Conventional Commits message, for example `feat(products): filter by name prefix`.
6. Open a pull request and fill in the template. CI must pass before merge.

## Git hooks

`npm ci` installs the Husky hooks:

- `pre-commit` runs oxlint and Prettier on the staged files (lint-staged).
- `commit-msg` runs commitlint.

## Decisions

If a change makes a significant design choice (a new dependency, a new pattern, a change of behavior), add an ADR in [docs/adr](docs/adr/README.md).

## Tests

- Unit tests (`*.unit.ts`, next to the code) for logic that needs no database. Mock the repository, not Sequelize.
- Integration tests (`test/integration/*.integration.ts`) for anything that depends on MySQL, HTTP or the guards. They use the real `AppModule` or the real database code.
- E2E tests (`test/e2e/*.e2e.ts`) for what only the running Docker image can show: files that the image needs at run time. After `npm run stack:up`, run them with `npm run test:e2e`.
- The load test (`test/load/products.load.ts`, k6) for changes that can change performance: a query, an index, the pool or a middleware. After `npm run stack:up`, run `npm run test:load` and compare the k6 summary with the [baseline](docs/operations.md#measured-capacity).
- A bug fix starts with a test that fails without the fix.
