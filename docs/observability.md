# Observability

The service has three telemetry signals: logs, metrics and traces. All three carry the same request id or trace id. You can therefore go from an alert to the metric, then to the trace and the log lines of one request.

| Signal  | Technology                   | Where it goes                                      |
| ------- | ---------------------------- | -------------------------------------------------- |
| Logs    | pino, JSON on stdout         | Any log collector (Docker, Loki, CloudWatch, ...). |
| Metrics | prom-client, `GET /metrics`  | Prometheus, then Grafana.                          |
| Traces  | OpenTelemetry SDK, OTLP/HTTP | Jaeger locally, or any OTLP backend.               |

## Run the local monitoring stack

1. Start the stack with the observability profile. The script also turns tracing on.

   ```bash
   npm run stack:up:observability
   ```

2. Send some traffic, for example with the requests of the [tutorial](tutorial.md).
3. Open the tools:

| Tool       | URL                    | Content                                                   |
| ---------- | ---------------------- | --------------------------------------------------------- |
| Grafana    | http://localhost:3001  | Dashboard "Products Service". Anonymous read-only access. |
| Prometheus | http://localhost:9090  | Raw metrics, alert rules (Alerts tab), targets.           |
| Jaeger     | http://localhost:16686 | Traces of the service `products-service`.                 |

## Logs

Every line is one JSON object on stdout, as the [twelve-factor](https://12factor.net/logs) method recommends. The container runtime or a log agent ships it.

```json
{
  "level": "warn",
  "time": "2026-12-04T11:29:59.142Z",
  "service": "products-service",
  "version": "1.0.0",
  "env": "production",
  "req": {
    "id": "e7193c97-264c-40e4-a6f5-d6a0c8aae348",
    "method": "PATCH",
    "url": "/api/v1/products/3/stock",
    "remoteAddress": "172.19.0.1"
  },
  "trace_id": "5a9041e75a1be63f5dee28ba9ec06132",
  "span_id": "b67581481f48f96a",
  "res": { "statusCode": 409 },
  "responseTime": 5,
  "msg": "request completed"
}
```

- The access log level follows the status: `info` for 2xx and 3xx, `warn` for 4xx, `error` for 5xx.
- `req.id` is the `X-Request-Id` of the response and the `requestId` of every error body.
- With tracing on, `trace_id` and `span_id` link the line to its trace in Jaeger.
- The `Authorization` and `Cookie` headers are redacted.
- Probe and scrape requests (`/health/*`, `/metrics`) are not logged.
- Unexpected errors (500) are logged once, with their stack, by `ProblemDetailsFilter`.

For a terminal, set `LOG_FORMAT=pretty`. To log every SQL statement with its duration, set `LOG_LEVEL=debug` and `DB_LOG_QUERIES=true`.

## Metrics

Prometheus scrapes `GET /metrics` every 15 seconds. Every series has the label `service="products-service"`.

| Metric                                 | Type      | Labels                                                                                       | Use                                                                                           |
| -------------------------------------- | --------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `http_server_request_duration_seconds` | histogram | `method`, `route`, `status_code`                                                             | Rate, errors and duration (RED). `route` is the template, for example `/api/v1/products/:id`. |
| `products_created_total`               | counter   | none                                                                                         | Business activity.                                                                            |
| `products_deleted_total`               | counter   | none                                                                                         | Business activity.                                                                            |
| `product_stock_changes_total`          | counter   | `operation` (`set`, `adjust`), `outcome` (`applied`, `insufficient_stock`, `limit_exceeded`) | Stock activity and refused orders.                                                            |
| `db_pool_connections`                  | gauge     | `state` (`in_use`, `idle`)                                                                   | Connection pool use.                                                                          |
| `db_pool_max_connections`              | gauge     | none                                                                                         | Pool size limit.                                                                              |
| `db_pool_pending_acquires`             | gauge     | none                                                                                         | Requests that wait for a connection. Above 0 means saturation.                                |
| `app_info`                             | gauge     | `version`, `node_version`                                                                    | Running version, for deploy markers.                                                          |
| `process_*`, `nodejs_*`                | various   | various                                                                                      | CPU, memory, heap, event loop lag, garbage collection.                                        |

The route label uses the route template, not the raw URL. The number of series therefore stays bounded, however many product ids the clients request.

Useful queries:

```promql
# Requests per second by route
sum by (route) (rate(http_server_request_duration_seconds_count{route!~"/health/.*|/metrics"}[5m]))

# Share of 5xx responses
sum(rate(http_server_request_duration_seconds_count{status_code=~"5.."}[5m]))
  / sum(rate(http_server_request_duration_seconds_count[5m]))

# 95th percentile latency
histogram_quantile(0.95, sum by (le) (rate(http_server_request_duration_seconds_bucket[5m])))

# Orders refused for lack of stock, per minute
sum(rate(product_stock_changes_total{outcome="insufficient_stock"}[5m])) * 60
```

## Dashboard

Grafana provisions the dashboard from [docker/grafana/dashboards/products-service.json](../docker/grafana/dashboards/products-service.json). It has these rows:

- Summary: up, request rate, 5xx share, p95 latency, uptime, version.
- Traffic (RED): requests per route, responses per status code, latency percentiles, p95 per route.
- Business: products created and deleted, stock changes by outcome.
- Database: pool connections by state, pending acquires.
- Runtime: event loop lag, memory, CPU.

The screenshot shows the dashboard during `LOAD_SCALE=2 npm run test:load`. For the numbers of each run, see [measured capacity](operations.md#measured-capacity).

![Grafana dashboard of the service during a k6 load test](images/grafana-load-test.png)

## Alerts

Prometheus loads the rules from [docker/prometheus/rules/products-service.yml](../docker/prometheus/rules/products-service.yml). They page on symptoms that users feel, not on causes. Each alert links to its section of the [runbook](operations.md#alert-runbook).

| Alert                            | Condition                                                     | Severity |
| -------------------------------- | ------------------------------------------------------------- | -------- |
| `ProductsServiceDown`            | Prometheus cannot scrape the service for 1 minute.            | critical |
| `ProductsServiceHighErrorRate`   | More than 5% of requests answer 5xx for 5 minutes.            | critical |
| `ProductsServiceHighLatency`     | p95 latency above 500 ms for 10 minutes.                      | warning  |
| `ProductsServiceDbPoolSaturated` | Requests wait for a connection for 5 minutes.                 | warning  |
| `ProductsServiceEventLoopLag`    | Event loop lag p99 above 200 ms for 5 minutes.                | warning  |
| `ProductsServiceHighMemory`      | Resident memory above 400 MiB (limit 512 MiB) for 10 minutes. | warning  |

The local stack has no Alertmanager. The Alerts tab of Prometheus shows which rules fire. In production, connect Prometheus to Alertmanager and route by `severity`.

## Traces

Tracing is off by default (`OTEL_SDK_DISABLED=true`). With `OTEL_SDK_DISABLED=false`, the OpenTelemetry SDK starts before the application (`node --import ./dist/instrumentation.js`) and exports spans over OTLP/HTTP to `OTEL_EXPORTER_OTLP_ENDPOINT`.

A trace of `PATCH /api/v1/products/:id/stock` contains these spans:

```text
PATCH /api/v1/products/:id/stock              HTTP server span
  middleware - requestIdMiddleware, helmetMiddleware, jsonParser, httpMetrics
  request handler
    ProductsService.updateStock                @Traced()
      ProductsRepository.adjustStock           @Traced()
        START TRANSACTION, UPDATE, SELECT, COMMIT    mysql2 spans
```

The OpenTelemetry Nest instrumentation does not support NestJS 12 yet. The `@Traced()` decorator on the service and repository methods fills that gap. An expected domain error (404, 409, 422) keeps the span status OK and adds the attribute `app.error.code`. An unexpected error sets the span status to ERROR and records the exception.

SQL spans contain the statement text without parameter values, so no customer data reaches the trace backend. Probes and scrapes are not traced.

To sample in production, set the standard variables, for example `OTEL_TRACES_SAMPLER=parentbased_traceidratio` and `OTEL_TRACES_SAMPLER_ARG=0.1`.
