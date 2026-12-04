# 0001. Platform and code structure: Node.js 26, NestJS 12, four layers

Date: 2026-12-04. Status: Accepted.

## Context

The specification asks for NestJS, Sequelize, MySQL and dependency injection. NestJS 12 packages are ES modules only. A Sequelize model is an active record: code that holds a model instance can save it, so persistence spreads through the code. Four layers (domain, application, infrastructure, presentation) keep the business logic away from HTTP and SQL. In December 2026, the distroless images still shipped an OpenSSL version that Debian had already fixed.

## Decision

- The service is an ES module package on Node.js 26 (the active LTS) and TypeScript 6. Relative imports end in `.js`. TypeScript 7 waits for support in the Nest CLI.
- The image runs on `cgr.dev/chainguard/node`, pinned by digest. Chainguard rebuilds it every day on Wolfi, so security fixes arrive sooner than in distroless. Unlike distroless, it contains a busybox shell and npm.
- Vitest runs the tests, and oxlint lints the code. `tsx` emits no decorator metadata, so the app always runs from the compiled `dist/`.
- The code has four layers. Each layer is a folder of `src/`, with one folder per feature: `domain/`, `application/`, `infrastructure/` and `presentation/`.
- The business logic lives in application services. The domain layer has models, rules and interfaces, but no services.
- Imports go one way. `domain/` imports no other layer, and `presentation/` never imports `infrastructure/`. `src/architecture.unit.ts` fails on a wrong import.
- Only the infrastructure layer uses Sequelize. `ProductsRepository` implements `IProductsRepository` and returns frozen plain `Product` objects.

## Consequences

- The unit tests of a service mock the repository interface. A new ORM changes only the infrastructure layer.
- A second feature adds one folder in each layer that it needs.
