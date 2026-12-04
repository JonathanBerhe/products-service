# Security

This document lists the security controls of the service, the threats they address, and the checklist for a production deployment.

## Controls

| Area                 | Control                                                                                                                                                                                                                                                                                                                                                | Where                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Authentication       | RS256 JWT access tokens from an external identity provider. The service makes sure that the signature, `iss`, `aud`, `exp`, `nbf` and `sub` are valid, with a 30 s clock tolerance.                                                                                                                                                                    | `src/infrastructure/auth/jwt-auth.provider.ts`                                         |
| Algorithm allow-list | Only the asymmetric algorithms in `AUTH_JWT_ALGORITHMS`. `none` and HMAC algorithms are refused, which blocks the algorithm confusion attack. The integration suite tests both attacks.                                                                                                                                                                | `src/config/configuration.ts`, `test/integration/auth.integration.ts`                  |
| Authorization        | Scopes `products:read` and `products:write`, applied by a policy before the handler. Routes without a declaration are denied by default.                                                                                                                                                                                                               | `src/presentation/rest/products/product.policy.ts`                                     |
| Input                | Every body, query and path parameter goes through a DTO. Unknown fields are refused. Strings have length limits and patterns. Names cannot contain control characters.                                                                                                                                                                                 | `src/presentation/rest/products/products-request.dto.ts`                               |
| SQL injection        | Sequelize binds every value as a parameter. The one SQL fragment (`stock + delta`) uses an integer that the DTO already accepted, escaped again.                                                                                                                                                                                                       | `src/infrastructure/db/repositories/products.repository.ts`                            |
| Error messages       | Unexpected errors answer a generic 500. SQL, stack traces and file paths stay in the logs.                                                                                                                                                                                                                                                             | `src/presentation/http/errors/problem-details.filter.ts`                               |
| Abuse                | Rate limit per client IP, before authentication, so it also slows token guessing. JSON bodies above 100 KB are refused.                                                                                                                                                                                                                                | `src/presentation/http/throttling.module.ts`, `src/presentation/http/configure-app.ts` |
| Browser              | Helmet headers (CSP, HSTS, `nosniff`, frame protection). CORS is off unless origins are listed.                                                                                                                                                                                                                                                        | `src/presentation/http/configure-app.ts`                                               |
| Logs                 | The `Authorization` and `Cookie` headers are redacted. If an incoming request id is too long or not log-safe, the service replaces it.                                                                                                                                                                                                                 | `src/infrastructure/logging/logging.module.ts`, `src/shared/http/request-id.ts`        |
| Database             | Two users: the API can read and write rows, only the migration user can change the schema. TLS to MySQL by default. `CHECK` and unique constraints back the API rules.                                                                                                                                                                                 | `docker/mysql/initdb/`, `src/infrastructure/db/`                                       |
| Container            | Minimal Chainguard image (Wolfi) without a package manager, pinned by digest, non-root user, read-only root file system, all Linux capabilities dropped, `no-new-privileges`. Ports bound to 127.0.0.1 in Compose. The image keeps only the dependency files that the service loads (22 MB with their license files), so scanners have less to report. | `Dockerfile`, `compose.yaml`                                                           |
| Supply chain         | `npm ci --ignore-scripts` in the image build. `npm audit` and a Trivy image scan in CI. GitHub Actions pinned to commit SHAs. Dependabot for npm, Docker and Actions.                                                                                                                                                                                  | `.github/`                                                                             |
| Secrets              | No secret in the image or the repository. The dev key pair is created locally in `.dev/` (ignored by git). The JWT public key comes from a file or a JWKS URL.                                                                                                                                                                                         | `.gitignore`, `.dockerignore`                                                          |

## Threats and answers

| Threat                     | Answer                                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Forged token               | The signature must match the public key of the identity provider. Tokens from other issuers or audiences are refused.                          |
| Stolen token               | Short token lifetime (identity provider setting). The service keeps no session, so revocation happens at the identity provider.                |
| Privilege escalation       | Write operations need the `products:write` scope. A read-only token gets 403 before validation, so it learns nothing about the body.           |
| Overselling under load     | Atomic conditional `UPDATE` and a `CHECK (stock >= 0)` constraint.                                                                             |
| Enumeration of products    | Ids are sequential, so authenticated clients can guess them. Every route needs a token with a scope, so anonymous enumeration is not possible. |
| Denial of service          | Rate limit, body limit, page size and depth limits, pool acquire timeout, container memory and CPU limits.                                     |
| Information leak in errors | Generic 500 body. The `requestId` links the client report to the full log entry.                                                               |

## Production checklist

1. Use a real identity provider: set `AUTH_JWKS_URI`, `AUTH_JWT_ISSUER` and `AUTH_JWT_AUDIENCE`. Never deploy the dev key pair.
2. Keep access tokens short-lived (15 minutes or less) at the identity provider.
3. Set `DB_SSL_MODE=verify` with `DB_SSL_CA_FILE`.
4. Create the two database users with the grants of `docker/mysql/initdb/01-create-users.sh`, with strong generated passwords from a secret manager.
5. Terminate TLS at the load balancer and set `TRUST_PROXY` to its hop count or subnets, so the rate limit sees real client IPs.
6. If you run more than one container, move the rate-limit counters to Redis, or limit at the gateway.
7. Block `/metrics` from the internet. Consider `SWAGGER_ENABLED=false` for a public API.
8. If browsers call the API directly, list their origins in `CORS_ORIGINS`. Otherwise, keep it empty.
9. Pin the base images by digest, and let Dependabot propose updates.
10. Send the logs to a store with access control, and keep them for your audit period.

## Report a vulnerability

Do not open a public issue. Send the details to the repository owner, with the steps to reproduce.
