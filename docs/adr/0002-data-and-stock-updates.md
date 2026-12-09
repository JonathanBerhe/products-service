# 0002. Data: migrations, atomic stock updates, integer money and offset pages

Date: 2026-12-04. Status: Accepted. Changed on 2026-12-09: money as integer cents, as a financial system needs.

## Context

The service owns the `products` table. Many orders change the stock of one product at the same time. A read followed by a write loses updates and can sell the last unit twice. JavaScript numbers are binary floats and cannot hold most prices exactly.

## Decision

- Umzug runs the TypeScript migrations in `src/infrastructure/db/migrations`. A separate `migrate` command runs them with a user that has DDL rights. The API user has only `SELECT`, `INSERT`, `UPDATE` and `DELETE`.
- The database enforces the rules too: a unique index on `productToken`, and `CHECK` constraints on `stock` and `priceCents`.
- `PATCH /api/v1/products/{id}/stock` takes `delta` or `stock`. A delta is one conditional statement: `UPDATE ... SET stock = stock + :delta WHERE id = :id AND stock >= -:delta`. If no row changes, the API answers 404, 409 or 422.
- `stock` sets an absolute value, for example after an inventory count. The last write wins.
- Money is an integer number of cents inside the service: the `priceCents BIGINT` column, the entity, the domain and the services. No float holds an amount.
- The API takes and returns `price` as a JSON number with up to 2 decimal places. The presentation layer converts it through its decimal text, so 4.35 becomes 435 cents, and it refuses 3 decimal places instead of rounding.
- Lists use offset pages: `page` from 1 to 10,000 and `limit` from 1 to 100. They sort on indexed columns, with `id` as the tie breaker.

We rejected optimistic locking, because every order needs a read first. We rejected `SELECT ... FOR UPDATE`, because the lock spans two round trips.

## Consequences

- No update gets lost and no order oversells, with one round trip per change.
- Clients get the price as a JSON number, so 89.90 arrives as 89.9. They format it for display and do not calculate with floats.
- A delta is not idempotent (safe to repeat). After a lost response, the client reads the product before it retries.
- A migration must work with the previous API version during a rollout.
- The count query runs on every page. For exports, add keyset pagination (a cursor on `createdAt` and `id`).
