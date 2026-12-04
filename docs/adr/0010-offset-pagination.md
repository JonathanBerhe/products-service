# 0010. Offset pagination with limits

Date: 2026-12-04. Status: Accepted.

## Context

The list endpoint must be paginated. Offset pagination (`page`, `limit`) is what most clients and UIs expect: page numbers and a total count. Its cost grows with the offset, because the database reads and discards the skipped rows. Keyset (cursor) pagination is stable and fast at any depth, but has no total and no jump to page N.

## Decision

- Offset pagination with `page` (1 to 10,000) and `limit` (1 to 100, default 20), and a `meta` object with `totalItems`, `totalPages`, `hasNextPage` and `hasPreviousPage`.
- Sorting on an allow-list of indexed columns (`createdAt`, `name`, `price`), with `id` as the tie breaker, so the order is stable and no row shows up on two pages.
- An exact `productToken` filter for lookups by business key.

## Consequences

- The response gives UIs everything they need for page controls.
- The count query runs on every page. On a large table, add keyset pagination as a second mode (`cursor` on `(createdAt, id)`) for exports and infinite scrolling.
