# 0005. Atomic stock updates with a conditional UPDATE

Date: 2026-12-04. Status: Accepted.

## Context

The specification asks for an endpoint that updates the stock of a product. In an e-commerce platform, many orders change the stock of the same product at the same time. A read-modify-write ("read 5, write 4") loses updates under concurrency, and a separate read before the write lets two orders take the last unit.

## Decision

`PATCH /api/v1/products/{id}/stock` takes exactly one of two fields:

- `delta`: a relative change, applied in one statement: `UPDATE products SET stock = stock + :delta WHERE id = :id AND stock >= -:delta`. If no row changes, the repository reads the row in the same transaction to answer 404 (no product), 409 `INSUFFICIENT_STOCK` or 422 `STOCK_LIMIT_EXCEEDED`.
- `stock`: an absolute value, for corrections such as an inventory count. Last write wins, which is the expected meaning of "set".

We rejected these options:

- Optimistic locking with a version column and `If-Match`: correct, but every order needs a read first, and conflicts make clients retry under load.
- `SELECT ... FOR UPDATE` then `UPDATE`: correct, but it holds the row lock for two round trips.

## Consequences

- No lost updates and no overselling, with one round trip per change. The e2e suite proves it with 25 parallel orders against a stock of 10.
- `delta` is not idempotent. A client that loses a response reads the product before it retries. An `Idempotency-Key` header is a possible extension.
- A `CHECK (stock >= 0)` constraint backs the rule in the database.
