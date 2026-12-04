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

[ADR 0005](docs/adr/0005-testing.md) describes the test layers, their files and commands. To choose a layer:

- Unit: logic that needs no database. Mock the repository interface, not Sequelize.
- Integration: anything that depends on MySQL, HTTP or the guards.
- E2E: only what the running Docker image can show, for example a file that the image needs at run time.
- Load: a change that can change performance, for example a query, an index or the pool. Compare the k6 summary with the [baseline](docs/operations.md#measured-capacity).
- A bug fix starts with a test that fails without the fix.
