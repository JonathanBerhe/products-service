import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../utils/test-app.js';
import { readWriteToken } from '../utils/tokens.js';

const PRODUCTS = '/api/v1/products';

describe('Platform behavior (e2e)', () => {
  let t: TestApp;
  let auth: string;

  beforeAll(async () => {
    t = await createTestApp();
    await t.reset();
    auth = `Bearer ${readWriteToken()}`;
  });

  afterAll(async () => {
    await t.close();
  });

  describe('health probes', () => {
    it('reports liveness without checking dependencies', async () => {
      const response = await request(t.server).get('/health/live').expect(200);
      expect(response.body.status).toBe('ok');
    });

    it('reports readiness with a database ping', async () => {
      const response = await request(t.server).get('/health/ready').expect(200);
      expect(response.body.info.database.status).toBe('up');
    });
  });

  describe('metrics', () => {
    it('exposes RED, runtime, pool and business metrics for Prometheus', async () => {
      await request(t.server)
        .post(PRODUCTS)
        .set('Authorization', auth)
        .send({ productToken: 'MET-1', name: 'Metric', price: 1, stock: 2 })
        .expect(201);
      await request(t.server)
        .patch(`${PRODUCTS}/1/stock`)
        .set('Authorization', auth)
        .send({ delta: -5 })
        .expect(409);
      await request(t.server).get(`${PRODUCTS}/1`).set('Authorization', auth).expect(200);

      const response = await request(t.server).get('/metrics').expect(200);
      expect(response.headers['content-type']).toContain('text/plain');
      const metrics = response.text;
      expect(metrics).toMatch(
        /http_server_request_duration_seconds_count\{service="products-service",method="GET",route="\/api\/v1\/products\/:id",status_code="200"\} 1/,
      );
      expect(metrics).toContain('products_created_total{service="products-service"} 1');
      expect(metrics).toContain(
        'product_stock_changes_total{operation="adjust",outcome="insufficient_stock",service="products-service"} 1',
      );
      expect(metrics).toMatch(/db_pool_connections\{state="idle"/);
      expect(metrics).toMatch(/db_pool_max_connections\{service="products-service"\} \d+/);
      expect(metrics).toContain('nodejs_eventloop_lag_seconds');
      expect(metrics).toMatch(/app_info\{version="[^"]+"/);
    });
  });

  describe('request ids', () => {
    it('echoes a well-formed X-Request-Id', async () => {
      const response = await request(t.server)
        .get('/health/live')
        .set('X-Request-Id', 'trace-abc-123')
        .expect(200);
      expect(response.headers['x-request-id']).toBe('trace-abc-123');
    });

    it('replaces an unsafe X-Request-Id and puts the id in error bodies', async () => {
      const response = await request(t.server)
        .get(`${PRODUCTS}/999`)
        .set('Authorization', auth)
        .set('X-Request-Id', 'bad id with spaces')
        .expect(404);
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(response.body.requestId).toBe(response.headers['x-request-id']);
    });
  });

  describe('HTTP hardening', () => {
    it('sends security headers', async () => {
      const response = await request(t.server).get('/health/live').expect(200);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['content-security-policy']).toContain("default-src 'self'");
      expect(response.headers['strict-transport-security']).toBeDefined();
      expect(response.headers['x-powered-by']).toBeUndefined();
    });

    it('does not enable CORS unless origins are configured', async () => {
      const response = await request(t.server)
        .options(PRODUCTS)
        .set('Origin', 'https://evil.test')
        .set('Access-Control-Request-Method', 'POST');
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('answers 400 MALFORMED_JSON for an invalid body, with a request id', async () => {
      const response = await request(t.server)
        .post(PRODUCTS)
        .set('Authorization', auth)
        .set('Content-Type', 'application/json')
        .send('{"productToken":')
        .expect(400);
      expect(response.body).toMatchObject({
        code: 'MALFORMED_JSON',
        requestId: expect.any(String),
      });
    });

    it('answers 413 for a body above the limit', async () => {
      const response = await request(t.server)
        .post(PRODUCTS)
        .set('Authorization', auth)
        .send({ name: 'x'.repeat(200_000) })
        .expect(413);
      expect(response.body.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('answers unknown routes with a problem document', async () => {
      const response = await request(t.server)
        .get('/api/v1/unknown')
        .set('Authorization', auth)
        .expect(404);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.body.code).toBe('NOT_FOUND');
    });

    it('does not serve unversioned product routes', async () => {
      await request(t.server).get('/products').set('Authorization', auth).expect(404);
    });
  });

  describe('OpenAPI', () => {
    it('serves the OpenAPI document with every operation', async () => {
      const response = await request(t.server).get('/docs/openapi.json').expect(200);
      expect(response.body.openapi).toMatch(/^3\./);
      expect(Object.keys(response.body.paths)).toEqual(
        expect.arrayContaining([
          PRODUCTS,
          `${PRODUCTS}/{id}`,
          `${PRODUCTS}/{id}/stock`,
          '/health/ready',
        ]),
      );
      expect(response.body.components.securitySchemes.bearer).toMatchObject({ scheme: 'bearer' });
    });

    it('serves Swagger UI', async () => {
      await request(t.server).get('/docs').expect(200);
    });
  });
});

describe('Configurable behavior (e2e)', () => {
  it('limits the request rate per client before authentication runs', async () => {
    const t = await createTestApp({ RATE_LIMIT_MAX: '3', RATE_LIMIT_TTL_MS: '60000' });
    try {
      for (let i = 0; i < 3; i++) {
        // Sequential on purpose: each request must be counted before the next one.
        // eslint-disable-next-line no-await-in-loop
        await request(t.server).get(PRODUCTS).expect(401);
      }
      const response = await request(t.server).get(PRODUCTS).expect(429);
      expect(response.headers['retry-after']).toBeDefined();
      expect(response.body.code).toBe('RATE_LIMITED');
      // Probes are never limited, so a busy instance does not look dead.
      await request(t.server).get('/health/live').expect(200);
    } finally {
      await t.close();
    }
  });

  it('enables CORS for configured origins only', async () => {
    const t = await createTestApp({ CORS_ORIGINS: 'https://shop.test' });
    try {
      const allowed = await request(t.server)
        .options(PRODUCTS)
        .set('Origin', 'https://shop.test')
        .set('Access-Control-Request-Method', 'POST');
      expect(allowed.headers['access-control-allow-origin']).toBe('https://shop.test');

      const denied = await request(t.server)
        .options(PRODUCTS)
        .set('Origin', 'https://evil.test')
        .set('Access-Control-Request-Method', 'POST');
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      await t.close();
    }
  });

  it('hides the API docs when SWAGGER_ENABLED=false', async () => {
    const t = await createTestApp({ SWAGGER_ENABLED: 'false' });
    try {
      await request(t.server).get('/docs/openapi.json').expect(404);
    } finally {
      await t.close();
    }
  });
});
