import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { Registry } from 'prom-client';
import { describe, expect, it, vi } from 'vitest';
import { createHttpMetricsMiddleware, routeLabel } from './http-metrics.middleware.js';

describe('routeLabel', () => {
  it('uses the route template, not the raw URL', () => {
    const request = { baseUrl: '', route: { path: '/api/v1/products/:id' } } as unknown as Request;
    expect(routeLabel(request)).toBe('/api/v1/products/:id');
  });

  it('labels requests that matched no route', () => {
    expect(routeLabel({ baseUrl: '' } as Request)).toBe('unmatched');
  });
});

describe('createHttpMetricsMiddleware', () => {
  it('records the duration when the response finishes', async () => {
    const registry = new Registry();
    const middleware = createHttpMetricsMiddleware(registry);
    const request = { method: 'GET', baseUrl: '', route: { path: '/api/v1/products/:id' } };
    const response = Object.assign(new EventEmitter(), { statusCode: 404 });
    const next = vi.fn();

    middleware(request as unknown as Request, response as unknown as Response, next);
    expect(next).toHaveBeenCalledOnce();
    response.emit('finish');

    const output = await registry.metrics();
    expect(output).toContain(
      'http_server_request_duration_seconds_count{method="GET",route="/api/v1/products/:id",status_code="404"} 1',
    );
  });
});
