# 0011. pino, Prometheus and OpenTelemetry for observability

Date: 2026-12-04. Status: Accepted.

## Context

The service must be observable in production without a vendor lock-in. The NestJS 12 scaffold proposes NestJS Observe, a hosted service. The OpenTelemetry Nest instrumentation does not support NestJS 12 yet.

## Decision

- Logs: pino through `nestjs-pino`, JSON on stdout, one request id per request (also in error bodies and the `X-Request-Id` header), credentials redacted.
- Metrics: `prom-client` with one registry per application instance, `GET /metrics`, the RED histogram labeled by route template, pool gauges and business counters.
- Traces: the OpenTelemetry Node SDK, loaded before the app with `--import` and the ESM loader hook, configured with the standard `OTEL_*` variables. HTTP, Express, mysql2 and pino are instrumented. A `@Traced()` decorator adds spans for service and repository methods.
- Local stack: Prometheus with alert rules, Grafana with a provisioned dashboard, and Jaeger, behind the Compose profile `observability`.

## Consequences

- Every signal uses an open standard, so the backend can change without code changes.
- The default `docker compose up` stays small: two containers.
- When the OpenTelemetry Nest instrumentation supports NestJS 12, it can replace `@Traced()` on controllers. The decorator stays useful for provider methods.
