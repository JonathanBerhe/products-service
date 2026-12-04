import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { Histogram, type Registry } from 'prom-client';

/** Seconds. Dense below 1 s, where the latency objective of this API sits. */
const DURATION_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/**
 * Route template of the request, for example `/api/v1/products/:id`. Using the template
 * instead of the raw URL keeps the label set small (bounded cardinality).
 */
export function routeLabel(request: Request): string {
  const route = (request as Request & { route?: { path?: unknown } }).route;
  return typeof route?.path === 'string' ? `${request.baseUrl}${route.path}` : 'unmatched';
}

/**
 * Express middleware that records `http_server_request_duration_seconds` for every request,
 * including those that guards, the throttler or the router reject. The labels follow the
 * RED method: rate and errors come from the count per status code, duration from the buckets.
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
