import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Histogram, type Registry } from 'prom-client';

/** Seconds. Most buckets are below 1 s, the range of the latency objective of this API. */
const DURATION_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/**
 * Returns the route template, for example `/api/v1/products/:id`, not the raw URL. This keeps the
 * label set small (bounded cardinality).
 */
export function routeLabel(request: Request): string {
  const route = (request as Request & { route?: { path?: unknown } }).route;
  return typeof route?.path === 'string' ? `${request.baseUrl}${route.path}` : 'unmatched';
}

/**
 * Records `http_server_request_duration_seconds` for every request, also the ones that guards, the
 * throttler or the router reject. RED method: the count per status code gives rate and errors.
 */
export function createHttpMetricsMiddleware(registry: Registry): RequestHandler {
  const duration = new Histogram({
    name: 'http_server_request_duration_seconds',
    help: 'Duration of HTTP requests handled by the server.',
    labelNames: ['method', 'route', 'status_code'],
    buckets: DURATION_BUCKETS,
    registers: [registry],
  });

  // A named function, so traces show "middleware - httpMetrics" instead of "<anonymous>".
  return function httpMetrics(request: Request, response: Response, next: NextFunction): void {
    const stop = duration.startTimer();
    response.once('finish', () => {
      stop({
        method: request.method,
        route: routeLabel(request),
        status_code: String(response.statusCode),
      });
    });
    next();
  };
}
