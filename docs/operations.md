# Operations

This document is for the people who deploy and run the service: the container contract, migrations, scaling, and the runbook for each alert.

## Container contract

| Item        | Value                                                                                                                                                                                                                                                  |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Image       | Multi-stage build on `cgr.dev/chainguard/node` (Wolfi, Node.js 26), pinned by digest. No package manager, but a busybox shell and npm. About 290 MB unpacked and 70 MB compressed. The application files (dist and the traced dependencies) are 22 MB. |
| Content     | `/app/package.json`, `/app/dist` (the tsc output) and `/app/node_modules` (only the files that `dist` loads, traced with `@vercel/nft` by [scripts/build-standalone.ts](../scripts/build-standalone.ts)).                                              |
| User        | UID 65532 (`node` in the image). The application files belong to root and are read-only for the process.                                                                                                                                               |
| Port        | `3000` (`PORT`).                                                                                                                                                                                                                                       |
| Command     | `node --enable-source-maps --import ./dist/instrumentation.js dist/main.js`                                                                                                                                                                            |
| Liveness    | `GET /health/live`. The image `HEALTHCHECK` runs `dist/healthcheck.js` against it.                                                                                                                                                                     |
| Readiness   | `GET /health/ready`, includes a database ping with a 1.5 s timeout.                                                                                                                                                                                    |
| Shutdown    | Handles `SIGTERM`. Give it at least `SHUTDOWN_GRACE_MS` plus 10 seconds (`stop_grace_period`).                                                                                                                                                         |
| File system | Runs with a read-only root file system. Only `/tmp` needs to be writable.                                                                                                                                                                              |
| Logs        | JSON on stdout.                                                                                                                                                                                                                                        |
| Secrets     | The JWT public key through a file (`AUTH_JWT_PUBLIC_KEY_FILE`), or a JWKS URL.                                                                                                                                                                         |

The image keeps only the dependency files that the tracer finds. If you change dependencies, run the e2e tests against the image before you merge. The last command restarts the API with tracing on, to load the OpenTelemetry bootstrap too:

```bash
npm run stack:up
npm run test:e2e
npm run test:e2e:tracing
```

Build and run the image without Compose:

```bash
docker build -t products-service:1.0.0 --build-arg APP_VERSION=1.0.0 .
docker run --rm -p 3000:3000 --read-only --tmpfs /tmp --cap-drop ALL \
  --security-opt no-new-privileges:true --env-file production.env products-service:1.0.0
```

## Deploy a new version

1. Build the image and push it with an immutable tag, for example the commit SHA.
2. Run the migrations with the migration user, and wait for exit code 0:

   ```bash
   docker run --rm --env-file migrate.env products-service:<tag> dist/infrastructure/db/cli/migrate.js up
   ```

3. Roll out the new API containers one at a time. Wait until `/health/ready` answers 200 before you stop an old container.
4. Watch the dashboard for 10 minutes: 5xx share, p95 latency, `app_info` version.

Migrations must stay compatible with the previous version of the API, because old and new containers run side by side during a rollout. To rename or remove a column, use the expand and contract pattern: add the new column, deploy, migrate the data, deploy, then remove the old column in a later release.

Never edit or reorder a migration that already ran in an environment. Add a new one at the end of [src/infrastructure/db/migrations/index.ts](../src/infrastructure/db/migrations/index.ts).

To revert the last migration:

```bash
docker run --rm --env-file migrate.env products-service:<tag> dist/infrastructure/db/cli/migrate.js down
```

## Scale

The API is stateless. You can run as many containers as the database accepts, behind a load balancer.

- Connections: each container opens up to `DB_POOL_MAX` connections. Keep `containers x DB_POOL_MAX` below the MySQL `max_connections`, with room for migrations and administration.
- Pool size: a small pool is faster than a large one. Start with 10 per container. If `db_pool_pending_acquires` stays above 0 while the database has spare CPU, raise it.
- Rate limit: the counters live in each process. With N containers, a client can send up to N times `RATE_LIMIT_MAX` per window. For an exact global limit, use the Redis storage of `@nestjs/throttler`, or limit at the gateway. See [ADR 0003](adr/0003-api-errors-and-security.md).
- Reads: if reads dominate, add MySQL read replicas and the `replication` option of Sequelize. The stock update keeps its read in the write transaction, so it never reads stale data.
- Deep pages: OFFSET pagination reads and discards every skipped row. The API caps `page` at 10,000 and `limit` at 100. For full exports, add keyset (cursor) pagination on `(createdAt, id)`. See [ADR 0002](adr/0002-data-and-stock-updates.md).
- Hot products: all orders for one product lock the same row for the duration of one short `UPDATE`. That handles thousands of changes per second. Above that, shard the stock into several rows per product.

### Measured capacity

`npm run test:load` sends a mix of reads, stock deltas on 10 hot products, and create, read and delete cycles. `LOAD_SCALE` multiplies the arrival rates. See [test/load/products.load.ts](../test/load/products.load.ts) and [ADR 0005](adr/0005-testing.md).

These results come from one laptop (Apple M5 Pro, Docker Desktop with 18 CPUs), with Node.js 24.23.0 on the distroless image of that time. The API container had a limit of 1 CPU and `DB_POOL_MAX=10`. MySQL ran on the same machine, with tracing off. Use the numbers to compare runs, not to size production.

| Run            | Peak target | Requests | Failed | p95    | p99     | Result                                   |
| -------------- | ----------- | -------- | ------ | ------ | ------- | ---------------------------------------- |
| `LOAD_SCALE=1` | 315 req/s   | 39,122   | 0      | 2.9 ms | 4.8 ms  | Pass                                     |
| `LOAD_SCALE=2` | 630 req/s   | 77,822   | 0      | 2.9 ms | 11.7 ms | Pass                                     |
| `LOAD_SCALE=4` | 1,260 req/s | 123,429  | 0      | 871 ms | 981 ms  | Fail: p95, and 31,682 dropped iterations |

At `LOAD_SCALE=4`, the API served about 890 requests per second at its peak, and it ran out of CPU. The Prometheus metrics of that run show:

- API CPU: 0.99 of the 1.0 limit (0.27 at `LOAD_SCALE=1`, 0.62 at `LOAD_SCALE=2`).
- Pool: 10 of 10 connections in use, and up to 831 requests that waited for a connection.
- Event loop lag p99: 76 ms (12 ms at `LOAD_SCALE=1`, 15 ms at `LOAD_SCALE=2`).
- p95 latency: about 980 ms on every route. The time went into queues, not into one slow query.
- Errors: none. No 5xx response and no pool timeout.

CPU is the first limit. To serve more traffic, add CPU or containers first. If `db_pool_pending_acquires` stays above 0 while the API has spare CPU, raise `DB_POOL_MAX`.

## Configuration in production

- Set `NODE_ENV=production`, `LOG_FORMAT=json` and `TRUST_PROXY` to the hop count or subnets of your load balancer.
- Set `AUTH_JWKS_URI`, `AUTH_JWT_ISSUER` and `AUTH_JWT_AUDIENCE` to the values of your identity provider.
- Set `DB_SSL_MODE=verify` and `DB_SSL_CA_FILE` to the CA of your MySQL server.
- The stack runs the newest MySQL release, 26.10. It is an Innovation release, which gets fixes only until the next release. Update MySQL when Dependabot proposes a new version. For a long support window, run the LTS line 9.7 instead.
- MySQL 26.10 refuses to open an 8.4 database. Start the database on 9.7 once, so that it upgrades, then on 26.10. This also applies to the local volume of the Compose stack. To start empty instead, run `npm run stack:reset`, which deletes the local data.
- Use two database users: the API user with `SELECT, INSERT, UPDATE, DELETE`, and the migration user with DDL rights. [docker/mysql/initdb/01-create-users.sh](../docker/mysql/initdb/01-create-users.sh) shows the grants.
- If the API is public and you publish the documentation elsewhere, set `SWAGGER_ENABLED=false`.
- Block `/metrics` at the edge. Only Prometheus needs it.
- Set `SHUTDOWN_GRACE_MS` a little higher than the probe interval of the load balancer.

## Alert runbook

Each alert in [docker/prometheus/rules/products-service.yml](../docker/prometheus/rules/products-service.yml) links to one section below.

### ProductsServiceDown

Prometheus cannot scrape `/metrics`.

1. Make sure that the containers run: `docker compose ps`. Look for restarts.
2. Read the last logs: `docker compose logs --tail 100 api`. A configuration error names the variable.
3. If the containers run, make sure that Prometheus can reach the service (network, port, `/metrics` blocked by a proxy).

### ProductsServiceHighErrorRate

More than 5% of requests answer 5xx.

1. In Grafana, open "Responses by status code" and "Requests per second by route" to find the route.
2. If the code is 503 `DATABASE_UNAVAILABLE`, go to the database: connectivity, CPU, locks, `max_connections`.
3. If the code is 500, search the logs for `"level":"error"` and use the `requestId` or `trace_id` to open the trace.
4. If the errors started with a deployment, roll back to the previous image.

### ProductsServiceHighLatency

The 95th percentile latency is above 500 ms.

1. Open "p95 latency by route" to find the slow route.
2. Open slow traces of that route in Jaeger. Look at the SQL spans.
3. If SQL is slow, look at the MySQL slow query log and the indexes. If the pool waits, see the next alert.
4. If SQL is fast but the request is slow, look at the event loop lag and the CPU.

### ProductsServiceDbPoolSaturated

Requests wait for a database connection.

1. Compare `db_pool_connections{state="in_use"}` with `db_pool_max_connections`.
2. If the queries are slow, fix the queries first: a larger pool only moves the queue to the database.
3. If the database has spare capacity, raise `DB_POOL_MAX` or add containers, within the `max_connections` budget.

### ProductsServiceEventLoopLag

The process cannot run callbacks on time, so every request waits.

1. Look at CPU and garbage collection in the "Runtime" row.
2. If CPU is at the container limit, add containers or raise the CPU limit.
3. If one request type blocks the loop, profile it locally with `npm run start:debug`.

### ProductsServiceHighMemory

Resident memory is close to the 512 MiB container limit.

1. Compare heap used and heap total over hours. A steady rise means a leak.
2. Restart one container and watch whether the trend comes back. Then take a heap snapshot with `--inspect` in a staging environment.
3. As a short-term action, raise the memory limit.
