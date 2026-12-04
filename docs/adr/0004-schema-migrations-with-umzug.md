# 0004. Schema changes only through migrations, run by a separate process

Date: 2026-12-04. Status: Accepted.

## Context

`sequelize.sync()` derives the schema from the models. It cannot express data migrations, cannot be reviewed as a diff, and needs DDL rights at runtime. Several containers that migrate at startup also race with each other.

## Decision

- Migrations are TypeScript files in `src/database/migrations`, listed explicitly in `index.ts`, run by Umzug with the `SequelizeStorage` (table `SequelizeMeta`, the same as the Sequelize CLI).
- A separate command (`dist/database/cli/migrate.js`) runs them with the migration user, which has DDL rights. In Compose, the `migrate` service runs before the API, and the API waits for it to succeed.
- The API connects with a user that has `SELECT, INSERT, UPDATE, DELETE` only.
- The migration adds the invariants to the database too: a unique index on `productToken`, `CHECK` constraints on `stock` and `price`.

## Consequences

- A compromised API process cannot drop or alter tables.
- The e2e suite applies the same migrations to a fresh MySQL and tests that `down` then `up` works.
- Migrations must stay compatible with the previous API version during a rollout (expand and contract). See [operations.md](../operations.md#deploy-a-new-version).
