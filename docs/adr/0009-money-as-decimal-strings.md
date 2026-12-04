# 0009. Money as exact decimal strings

Date: 2026-12-04. Status: Accepted.

## Context

The specification defines `price` as a decimal column. JavaScript numbers are binary floats: `0.1 + 0.2` is `0.30000000000000004`, and most prices have no exact representation. Rounding silently is a billing bug.

## Decision

- The column is `DECIMAL(12,2)`, and Sequelize reads it as a string.
- The API accepts a JSON number or a decimal string, at least 0, with at most 2 decimal places and 10 integer digits. It normalizes the value to 2 decimal places (`24.9` becomes `"24.90"`). A value with 3 decimal places is refused, never rounded.
- Responses always return the price as a string.

## Consequences

- No precision loss between the client, the service and the database.
- Clients that calculate with prices use a decimal library or integer cents. The OpenAPI document states the format.
