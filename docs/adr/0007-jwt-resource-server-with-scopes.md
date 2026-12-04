# 0007. OAuth 2.0 resource server with RS256 JWTs and scopes

Date: 2026-12-04. Status: Accepted.

## Context

A product catalog is changed by back-office tools and read by other services. User management belongs to an identity provider, not to a products service. NestJS 12 ships first-party authentication (`@nestjs/authentication`) and authorization (`@nestjs/authorization`) packages.

## Decision

- The service accepts access tokens that the identity provider signs, and never issues tokens. `JwtAuthProvider` extends `JwtBearerProvider` with a public key or a JWKS URL, the issuer and the audience. It accepts only asymmetric algorithms (RS256 by default).
- The claims become a `Principal` with a subject and scopes. There is no user table and no session store.
- `ProductPolicy` grants `read` with `products:read` and `write` with `products:write`. Each route declares `@Can(ProductPolicy, ...)`. The authorization guard denies routes without a declaration.
- Health, readiness and metrics are `@Public()`.
- For local development, `npm run dev:token` signs tokens with a key pair created by `npm run setup`. The e2e tests create a fresh key pair per run.

## Consequences

- Moving to a real identity provider changes three environment variables (`AUTH_JWKS_URI`, `AUTH_JWT_ISSUER`, `AUTH_JWT_AUDIENCE`).
- The first-party packages are at version 0.1. The provider and the policy are small, so moving to Passport or `jose` takes a day if their API changes.
- Revocation is the identity provider's job, through short token lifetimes.
