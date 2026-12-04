# 0008. In-process rate limiting before authentication

Date: 2026-12-04. Status: Accepted.

## Context

The service needs protection against clients that send too many requests, including attempts to guess tokens. A gateway usually does this in production, but the service must also be safe on its own.

## Decision

- `@nestjs/throttler` as a global guard, with a fixed window per client IP (`RATE_LIMIT_MAX` requests per `RATE_LIMIT_TTL_MS`).
- Its module is imported before the authentication module, so it runs first and also limits unauthenticated requests.
- Probes and metrics skip the limit, so a busy instance never looks dead.
- Counters live in process memory. `TRUST_PROXY` makes the limit use the real client IP behind a load balancer.

## Consequences

- With N containers, a client can send N times the limit. For an exact global limit, configure the Redis storage of the throttler or limit at the gateway. The [operations guide](../operations.md#scale) explains the choice.
- 429 responses carry `Retry-After` and the `RATE_LIMITED` code.
