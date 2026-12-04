/**
 * Tests of a running instance, by default the Docker image started by `npm run stack:up`.
 * The image keeps only the dependency files that @vercel/nft traced, so these tests exercise what
 * a missing file would break and the e2e tests (which run the sources with the full node_modules)
 * cannot see: lazy-loaded packages, files read from disk, and the OpenAPI document.
 *
 *   npm run stack:up && npm run test:image
 *   npm run test:image:tracing                 the same tests with OpenTelemetry on
 *   IMAGE_TEST_BASE_URL=http://localhost:3000 npm run test:image
 *
 * The tests of "product lifecycle" run in order and share one product. afterAll deletes it, also
 * when a test fails.
 */
import { existsSync, readFileSync } from 'node:fs';
import { JwtSigner } from '@nestjs/authentication';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readDevPrivateKey } from '../../scripts/lib/dev-keys.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const BASE_URL = (process.env.IMAGE_TEST_BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
/** A request that takes longer than this fails the test instead of hanging it. */
const REQUEST_TIMEOUT_MS = 10_000;

const token = new JwtSigner({
  key: readDevPrivateKey(),
  issuer: process.env.AUTH_JWT_ISSUER ?? 'https://auth.local.dev',
  audience: process.env.AUTH_JWT_AUDIENCE ?? 'products-service',
  ttl: '5m',
}).sign({ sub: 'image-test', scope: 'products:read products:write' });

interface Reply {
  status: number;
  headers: Headers;
  body: unknown;
  text: string;
}

async function call(method: string, path: string, body?: unknown, auth = true): Promise<Reply> {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(auth ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await response.text();
  let parsed: unknown = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON (metrics, HTML, empty 204): keep the text.
  }
  return { status: response.status, headers: response.headers, body: parsed, text };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * The document without info.version: the image takes the version from APP_VERSION (CI sets the
 * commit SHA), while docs/openapi.json is generated from package.json.
 */
function withoutVersion(document: unknown): unknown {
  if (!isObject(document) || !isObject(document.info)) return document;
  const { version: _version, ...info } = document.info;
  return { ...document, info };
}

describe(`Image test against ${BASE_URL}`, () => {
  it('answers the liveness and readiness probes', async () => {
    const live = await call('GET', '/health/live', undefined, false);
    const ready = await call('GET', '/health/ready', undefined, false);
    expect(live.status).toBe(200);
    expect(ready.status).toBe(200);
  });

  describe('product lifecycle', () => {
    const productToken = `IMAGE-TEST-${Date.now()}`;
    let created: Reply;
    let location = '';
    let deleted = false;

    beforeAll(async () => {
      created = await call('POST', '/api/v1/products', {
        productToken,
        name: 'Image test',
        price: 9.9,
        stock: 5,
      });
      location = created.headers.get('location') ?? '';
    });

    afterAll(async () => {
      // Clean up even when a test failed, for example because the API crashed.
      if (location && !deleted) {
        await call('DELETE', location).catch(() => undefined);
      }
    });

    it('creates a product: 201, a Location header and an exact decimal price', () => {
      expect(created.status).toBe(201);
      expect(location).toMatch(/^\/api\/v1\/products\/\d+$/);
      expect(created.body).toMatchObject({ productToken, price: '9.90', stock: 5 });
    });

    it('reads the created product', async () => {
      const read = await call('GET', location);
      expect(read.status).toBe(200);
      expect(read.body).toEqual(created.body);
    });

    it('applies a stock delta', async () => {
      const adjusted = await call('PATCH', `${location}/stock`, { delta: -2 });
      expect(adjusted.status).toBe(200);
      expect(adjusted.body).toMatchObject({ stock: 3 });
    });

    it('refuses an oversized delta with 409 INSUFFICIENT_STOCK as problem+json', async () => {
      const oversold = await call('PATCH', `${location}/stock`, { delta: -100 });
      expect(oversold.status).toBe(409);
      expect(oversold.body).toMatchObject({ code: 'INSUFFICIENT_STOCK', availableStock: 3 });
      expect(oversold.headers.get('content-type')).toMatch(/^application\/problem\+json/);
    });

    it('counts the requests, the product and the refused change in the metrics', async () => {
      // Anchored on sample lines, so the # HELP and # TYPE lines alone cannot match.
      const { text } = await call('GET', '/metrics', undefined, false);
      expect(text).toMatch(
        /^http_server_request_duration_seconds_count\{[^}]*route="\/api\/v1\/products"[^}]*\} [1-9]\d*$/m,
      );
      expect(text).toMatch(/^products_created_total\{[^}]*\} [1-9]\d*$/m);
      expect(text).toMatch(
        /^product_stock_changes_total\{[^}]*outcome="insufficient_stock"[^}]*\} [1-9]\d*$/m,
      );
      expect(text).toMatch(/^db_pool_connections\{[^}]*state="(idle|in_use)"[^}]*\} \d+$/m);
    });

    it('deletes the product, which is then gone', async () => {
      const response = await call('DELETE', location);
      expect(response.status).toBe(204);
      deleted = true;
      expect((await call('GET', location)).status).toBe(404);
    });
  });

  it('rejects an invalid body with 400 and field errors (class-validator is loaded)', async () => {
    const invalid = await call('POST', '/api/v1/products', {
      productToken: 'bad token',
      price: 1.999,
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: 'VALIDATION_FAILED', errors: expect.any(Array) });
  });

  it('rejects a request without a token with 401 MISSING_CREDENTIALS', async () => {
    const anonymous = await call('GET', '/api/v1/products', undefined, false);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body).toMatchObject({ code: 'MISSING_CREDENTIALS' });
  });

  it('serves Swagger UI and its assets', async () => {
    expect((await call('GET', '/docs', undefined, false)).status).toBe(200);
    expect((await call('GET', '/docs/swagger-ui-bundle.js', undefined, false)).status).toBe(200);
  });

  it('serves the OpenAPI document of docs/openapi.json (info.version aside)', async () => {
    const served = await call('GET', '/docs/openapi.json', undefined, false);
    const committed: unknown = JSON.parse(readFileSync('docs/openapi.json', 'utf8'));
    expect(withoutVersion(served.body)).toEqual(withoutVersion(committed));
  });
});
