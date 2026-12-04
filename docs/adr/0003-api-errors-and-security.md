# 0003. API errors and security: Problem Details, JWT scopes and a rate limit

Date: 2026-12-04. Status: Accepted.

## Context

Clients need a stable error code, not a human text to parse. An identity provider owns the users. The service only reads and changes products. It must also resist clients that send too many requests.

## Decision

- Every error is an RFC 9457 `application/problem+json` document with a stable `code` and the `requestId`. One global filter maps the errors to HTTP.
- A domain error extends `DomainError` with a `kind`: `not_found` gives 404, `conflict` 409 and `rule_violation` 422. An unexpected error gives a generic 500, and the log keeps the stack. A database outage gives 503 with `Retry-After`.
- The service is an OAuth 2.0 resource server: it accepts RS256 access tokens from the identity provider and never issues tokens.
- Each route declares `@Can(ProductPolicy, ...)` or `@Public()`. The policy needs the scope `products:read` or `products:write`. The guard denies a route without a declaration.
- A rate limit per client IP (`@nestjs/throttler`) runs before authentication, so it also slows token guessing. Probes and metrics have no limit.

## Consequences

- Clients branch on `code`. [docs/errors.md](../errors.md) lists every value.
- A real identity provider needs only `AUTH_JWKS_URI`, `AUTH_JWT_ISSUER` and `AUTH_JWT_AUDIENCE`.
- Each process counts its own requests. With N containers, a client can send N times the limit. For an exact limit, use the Redis storage of the throttler or the gateway.
