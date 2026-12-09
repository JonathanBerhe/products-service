# products-service

The products microservice of an e-commerce platform. It stores the product catalog in MySQL and exposes a versioned REST API to create, list, read, update the stock of, and delete products.

Built with NestJS 12, Sequelize 6 and MySQL 26.10. It runs in one Docker container, with Docker Compose for the local stack.

## Features

- CRUD API for products with offset pagination, sorting and filtering.
- Atomic stock updates: one conditional SQL `UPDATE` per change, so concurrent orders never oversell.
- Request validation with `class-validator`: one clear message per invalid field, unknown fields refused.
- Errors as RFC 9457 Problem Details (`application/problem+json`) with a stable `code` member.
- OAuth 2.0 resource server: RS256 JWT access tokens, scopes `products:read` and `products:write`.
- OpenAPI 3 document and Swagger UI, generated from the code. If the committed document is out of date, CI fails.
- Structured JSON logs (pino) with request ids, Prometheus metrics, OpenTelemetry traces.
- Health probes (liveness, readiness), graceful shutdown.
- Rate limiting, security headers (Helmet), strict CORS, body size limit, least-privilege database users, TLS to MySQL.
- Schema migrations with Umzug. The application never changes the schema at startup.
- Minimal Chainguard container image (Wolfi, Node.js 26), non-root and read-only, that keeps only the dependency files the service loads: about 290 MB unpacked and 70 MB to download, of which 22 MB are application files.
- Three test layers: 115 unit tests, 53 integration tests against a real MySQL 26.10 in Testcontainers, and 11 e2e tests against the running Docker image. A unit test does not repeat what an integration test already proves.
- A k6 load test with an open traffic model, and a measured local baseline: see [measured capacity](docs/operations.md#measured-capacity).

## Quick start

You need Docker with Compose v2 and Node.js 26 (for the helper scripts).

1. Install the dependencies.

   ```bash
   npm ci
   ```

2. Create `.env` and a local JWT key pair in `.dev/keys`.

   ```bash
   npm run setup
   ```

3. Start MySQL, run the migrations and start the API on http://localhost:3000.

   ```bash
   npm run stack:up
   ```

4. Get an access token with both scopes. The token is valid for one hour.

   ```bash
   TOKEN=$(npm run -s dev:token)
   ```

5. Create a product.

   ```bash
   curl -s -X POST http://localhost:3000/api/v1/products \
     -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
     -d '{"productToken":"MS-WL-002","name":"Wireless Mouse","price":24.99,"stock":340}'
   ```

6. Open the interactive API documentation at http://localhost:3000/docs. Click "Authorize" and paste the token.

The [tutorial](docs/tutorial.md) walks through every operation with real requests and responses.

To also start Prometheus, Grafana and Jaeger, run:

```bash
npm run stack:up:observability
```

Then open Jaeger at http://localhost:16686 and Grafana at http://localhost:3001 (dashboard "Products Service").

The screenshot shows the dashboard during a k6 load test at twice the base rate (`LOAD_SCALE=2 npm run test:load`), with a peak of about 630 requests per second. No request failed, and the API used at most 62% of its one CPU. For the k6 results of each run and the saturation point, see [measured capacity](docs/operations.md#measured-capacity).

![Grafana dashboard of the service during a k6 load test: request rate by route, latency percentiles, connection pool, event loop lag, memory and CPU](docs/images/grafana-load-test.png)

To stop everything, run `npm run stack:down`. To also delete the data volumes, run `npm run stack:reset`.

## API at a glance

All product routes are under `/api/v1` and need a bearer token. The OpenAPI document is in [docs/openapi.json](docs/openapi.json).

| Method   | Path                          | Scope            | Success | Description                                                                |
| -------- | ----------------------------- | ---------------- | ------- | -------------------------------------------------------------------------- |
| `POST`   | `/api/v1/products`            | `products:write` | 201     | Create a product. Returns a `Location` header.                             |
| `GET`    | `/api/v1/products`            | `products:read`  | 200     | List products, one page at a time.                                         |
| `GET`    | `/api/v1/products/{id}`       | `products:read`  | 200     | Get one product.                                                           |
| `PATCH`  | `/api/v1/products/{id}/stock` | `products:write` | 200     | Set the stock (`{"stock": 50}`) or change it atomically (`{"delta": -3}`). |
| `DELETE` | `/api/v1/products/{id}`       | `products:write` | 204     | Delete a product.                                                          |
| `GET`    | `/health/live`                | none             | 200     | Liveness probe.                                                            |
| `GET`    | `/health/ready`               | none             | 200     | Readiness probe, includes a database ping.                                 |
| `GET`    | `/metrics`                    | none             | 200     | Prometheus metrics.                                                        |
| `GET`    | `/docs`                       | none             | 200     | Swagger UI. The document is at `/docs/openapi.json`.                       |

The list endpoint takes these query parameters:

- `page`: page number, from 1.
- `limit`: items per page, from 1 to 100. The default is 20.
- `sortBy`: `createdAt` (default), `name` or `price`.
- `order`: `desc` (default) or `asc`.
- `productToken`: exact match on the business key.

A product looks like this. The price is a JSON number with up to 2 decimal places. Inside, the service stores it as an integer number of cents.

```json
{
  "id": 1,
  "productToken": "MS-WL-002",
  "name": "Wireless Mouse",
  "price": 24.99,
  "stock": 340,
  "createdAt": "2026-12-04T11:32:25.607Z",
  "updatedAt": "2026-12-04T11:32:25.607Z"
}
```

Every error is a Problem Details document. The [error catalog](docs/errors.md) lists each `code`.

## Authentication

The service is an OAuth 2.0 resource server. It accepts access tokens that an identity provider issues, and it never issues tokens. A token must:

- be a JWT signed with RS256 (the allowed algorithms are configurable, symmetric ones are refused),
- have the configured issuer (`iss`) and audience (`aud`),
- have a subject (`sub`) and an expiry (`exp`),
- carry the scopes of the operation in the `scope` claim (space-separated) or in an `scp` array.

For local development, `npm run dev:token` plays the identity provider. It signs tokens with the key pair from `npm run setup`. Options:

```bash
npm run -s dev:token -- --scope products:read --sub alice --ttl 15m
```

In production, set `AUTH_JWKS_URI` to the JWKS URL of your identity provider, and `AUTH_JWT_ISSUER` and `AUTH_JWT_AUDIENCE` to its values. See [docs/security.md](docs/security.md).

## Configuration

The service reads environment variables only. At startup, it makes sure that every variable is valid. If one is wrong, the service does not start and names the variable. The local values are in [.env.example](.env.example).

| Variable                      | Default                 | Description                                                                                    |
| ----------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `NODE_ENV`                    | `development`           | `development`, `test` or `production`.                                                         |
| `PORT`                        | `3000`                  | HTTP port.                                                                                     |
| `HOST`                        | `0.0.0.0`               | Listen address.                                                                                |
| `LOG_LEVEL`                   | `info`                  | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`.                                |
| `LOG_FORMAT`                  | `json`                  | `json` for log collectors, `pretty` for a terminal.                                            |
| `SWAGGER_ENABLED`             | `true`                  | Serve `/docs`.                                                                                 |
| `CORS_ORIGINS`                | empty                   | Comma-separated browser origins. Empty turns CORS off.                                         |
| `TRUST_PROXY`                 | `false`                 | Express `trust proxy`: `true`, `false`, a hop count or subnets. Set it behind a load balancer. |
| `BODY_LIMIT`                  | `100kb`                 | Largest accepted JSON body.                                                                    |
| `RATE_LIMIT_TTL_MS`           | `60000`                 | Rate limit window.                                                                             |
| `RATE_LIMIT_MAX`              | `300`                   | Requests per client and window.                                                                |
| `SHUTDOWN_GRACE_MS`           | `0`                     | After SIGTERM, time to keep serving while readiness reports "shutting down".                   |
| `DB_HOST`                     | `localhost`             | MySQL host.                                                                                    |
| `DB_PORT`                     | `3306`                  | MySQL port.                                                                                    |
| `DB_NAME`                     | `ecommerce`             | Database name.                                                                                 |
| `DB_USER`                     | required                | Runtime user (DML rights only).                                                                |
| `DB_PASSWORD`                 | required                | Runtime password.                                                                              |
| `DB_MIGRATION_USER`           | `DB_USER`               | Migration user (DDL rights). The migration command uses it.                                    |
| `DB_MIGRATION_PASSWORD`       | `DB_PASSWORD`           | Migration password.                                                                            |
| `DB_POOL_MIN`                 | `0`                     | Smallest pool size.                                                                            |
| `DB_POOL_MAX`                 | `10`                    | Largest pool size per instance.                                                                |
| `DB_POOL_ACQUIRE_TIMEOUT_MS`  | `10000`                 | Wait for a free connection before the request fails with 503.                                  |
| `DB_POOL_IDLE_MS`             | `10000`                 | Idle time before the pool closes a connection.                                                 |
| `DB_CONNECT_RETRY_ATTEMPTS`   | `10`                    | Connection attempts at startup.                                                                |
| `DB_CONNECT_RETRY_DELAY_MS`   | `3000`                  | Delay between attempts.                                                                        |
| `DB_SSL_MODE`                 | `required`              | `disabled`, `required` (encrypt) or `verify` (encrypt and check the server certificate).       |
| `DB_SSL_CA_FILE`              | none                    | CA certificate for `verify`.                                                                   |
| `DB_LOG_QUERIES`              | `false`                 | Log every SQL statement at debug level.                                                        |
| `AUTH_JWT_ISSUER`             | required                | Expected `iss` claim.                                                                          |
| `AUTH_JWT_AUDIENCE`           | required                | Expected `aud` claim.                                                                          |
| `AUTH_JWKS_URI`               | none                    | JWKS URL of the identity provider.                                                             |
| `AUTH_JWT_PUBLIC_KEY_FILE`    | none                    | Path to a PEM public key, for example a Docker secret.                                         |
| `AUTH_JWT_PUBLIC_KEY`         | none                    | PEM public key as text. Set exactly one of the three key sources.                              |
| `AUTH_JWT_ALGORITHMS`         | `RS256`                 | Comma-separated asymmetric algorithms.                                                         |
| `AUTH_JWT_CLOCK_TOLERANCE`    | `30s`                   | Clock skew allowed for `exp` and `nbf`.                                                        |
| `OTEL_SDK_DISABLED`           | `true` in `.env`        | `false` turns tracing on. Standard OpenTelemetry variable.                                     |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | `http://localhost:4318` | OTLP/HTTP collector.                                                                           |
| `OTEL_SERVICE_NAME`           | `products-service`      | Service name in traces.                                                                        |

## Development

Run the API on your machine with hot reload, against the MySQL container:

```bash
docker compose up -d --wait mysql migrate
npm run start:dev
```

Useful commands:

| Command                    | What it does                                                                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run setup`            | Create `.env` and the development key pair. With `-- --new-keys`, replace the key pair.                                                                |
| `npm test`                 | Unit tests (no Docker needed).                                                                                                                         |
| `npm run test:integration` | Integration tests. Starts MySQL 26.10 with Testcontainers, so Docker must run.                                                                         |
| `npm run test:cov`         | Unit and integration tests with merged coverage and thresholds.                                                                                        |
| `npm run lint`             | oxlint with type-aware rules.                                                                                                                          |
| `npm run typecheck`        | TypeScript, no output.                                                                                                                                 |
| `npm run format`           | Prettier.                                                                                                                                              |
| `npm run db:migrate`       | Apply pending migrations (`db:migrate:down`, `db:migrate:status`).                                                                                     |
| `npm run db:seed`          | Insert demo products. Safe to run twice.                                                                                                               |
| `npm run openapi:generate` | Rewrite `docs/openapi.json`. If the file is out of date, CI fails.                                                                                     |
| `npm run build:standalone` | Build `build/` as the image build stage does: the tsc output and only the dependency files it loads. Only the image proves that the trace is complete. |
| `npm run test:e2e`         | E2E tests against a running instance, for example the image started by `npm run stack:up`.                                                             |
| `npm run test:e2e:tracing` | Restart the API container with tracing on, then run the same e2e tests.                                                                                |
| `npm run test:load`        | k6 load test against the running image. `LOAD_SCALE=2` doubles the arrival rates. See [measured capacity](docs/operations.md#measured-capacity).       |

Git hooks (Husky) format and lint staged files, and commitlint enforces [Conventional Commits](https://www.conventionalcommits.org). See [CONTRIBUTING.md](CONTRIBUTING.md).

## Project structure

```text
src/
  main.ts                  creates the app and listens
  instrumentation.ts       OpenTelemetry bootstrap, loaded before the app
  app.module.ts            root module (the import order sets the guard order)
  core.module.ts           configuration, logger, metrics, telemetry, database
  domain/                  models, repository interfaces, domain errors
  application/             services with the business logic, business metrics
  infrastructure/          Sequelize (entities, repositories, migrations), auth, logging, telemetry
  presentation/            REST controllers and DTOs (rest/), HTTP setup, errors, validation (http/)
  shared/                  tracing, request ids, principal, metrics registry token
  config/                  environment validation and the typed configuration tree
test/                      integration (test/integration), e2e (test/e2e) and load (test/load) tests, shared setup
scripts/                   setup, dev keys, dev tokens, standalone build
docker/                    MySQL init script, Prometheus, Grafana
docs/                      tutorial, architecture, operations, security, ADRs, OpenAPI
```

## Documentation

- [Tutorial](docs/tutorial.md): every operation, with real requests and responses.
- [Architecture](docs/architecture.md): layers, request lifecycle, data model.
- [Error catalog](docs/errors.md): every error code and what a client does with it.
- [Observability](docs/observability.md): logs, metrics, traces, dashboards and alerts.
- [Operations](docs/operations.md): deployment, migrations, scaling and the alert runbook.
- [Security](docs/security.md): controls and the production checklist.
- [Architecture decision records](docs/adr/README.md): why the service is built this way.

## License

Private demo project. No license is granted.
