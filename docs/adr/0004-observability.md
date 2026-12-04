# 0004. Observability: pino, Prometheus and OpenTelemetry

Date: 2026-12-04. Status: Accepted.

## Context

The service must be observable in production without a lock-in to one vendor. The OpenTelemetry instrumentation for Nest does not support NestJS 12 yet.

## Decision

- pino writes JSON logs to stdout. Each request has one id, also in the error body and in the `X-Request-Id` header. The logs hide credentials.
- `prom-client` serves the metrics on `GET /metrics`, with one registry per app instance. The RED metrics (rate, errors, duration) use route templates as labels. Pool gauges and business counters complete them.
- The OpenTelemetry Node SDK loads before the app with `--import` and traces HTTP, Express, mysql2 and pino. The `@Traced()` decorator adds spans for service and repository methods.
- The Compose profile `observability` starts Prometheus with alert rules, Grafana with a dashboard, and Jaeger.

## Consequences

- Every signal uses an open standard, so the backend can change without a code change.
- When the OpenTelemetry instrumentation supports NestJS 12, it can replace `@Traced()` on the controllers.
