/**
 * Load test of the products API with k6 (https://k6.io). k6 runs in its own container in the
 * Compose network and sends an open-model mix of traffic, so a slow API cannot slow the load down:
 *
 * - browse:  reads (list pages and get by id), ramping up to 240 requests per second
 * - orders:  stock deltas of -1 on 10 hot products, ramping up to 60 per second (row lock contention)
 * - catalog: create, read and delete a product, 5 times per second
 *
 *   npm run stack:up && npm run test:load
 *   LOAD_SCALE=2 npm run test:load                  twice the arrival rates
 *
 * The thresholds fail the run when the API degrades: p95 latency above 500 ms, more than 1% of
 * failed requests, or iterations that k6 had to drop because the API was too slow.
 *
 * Local results show relative behavior (where the bottleneck is, how the pool behaves), not
 * production capacity: the API container has 1 CPU and MySQL runs on the same machine.
 */
import { check, fail } from 'k6';
import http from 'k6/http';
import type { Options } from 'k6/options';

const BASE_URL = (__ENV.BASE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const TOKEN = __ENV.K6_TOKEN || fail('K6_TOKEN is missing. Start the test with: npm run test:load');
const SCALE = Number(__ENV.LOAD_SCALE ?? '1');
const PRODUCTS = `${BASE_URL}/api/v1/products`;

const HOT_PRODUCTS = 10;
const CATALOG_PRODUCTS = 200;
const SORT_FIELDS = ['createdAt', 'name', 'price'];

const rate = (perSecond: number): number => Math.max(1, Math.round(perSecond * SCALE));
// k6 drops the iteration that makes it start a new VU during the run. Enough preallocated VUs
// absorb short latency spikes, so `dropped_iterations` counts only a real slowdown of the API.
const vus = (count: number, max: number): number => Math.min(max, Math.ceil(count * SCALE));

const params = (name: string) => ({
  headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  // One metric series per route, not one per product id.
  tags: { name },
});

// A 409 INSUFFICIENT_STOCK is a correct business answer, not a failed request.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 299 }, 409));

export const options: Options = {
  scenarios: {
    browse: {
      executor: 'ramping-arrival-rate',
      exec: 'browse',
      startRate: 0,
      timeUnit: '1s',
      preAllocatedVUs: vus(100, 400),
      maxVUs: 400,
      stages: [
        { duration: '30s', target: rate(80) },
        { duration: '1m', target: rate(240) },
        { duration: '1m', target: rate(240) },
        { duration: '30s', target: 0 },
      ],
    },
    orders: {
      executor: 'ramping-arrival-rate',
      exec: 'orders',
      startRate: 0,
      timeUnit: '1s',
      preAllocatedVUs: vus(40, 200),
      maxVUs: 200,
      stages: [
        { duration: '30s', target: rate(20) },
        { duration: '1m', target: rate(60) },
        { duration: '1m', target: rate(60) },
        { duration: '30s', target: 0 },
      ],
    },
    catalog: {
      executor: 'constant-arrival-rate',
      exec: 'catalog',
      rate: rate(5),
      timeUnit: '1s',
      duration: '3m',
      preAllocatedVUs: vus(10, 50),
      maxVUs: 50,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    'http_req_duration{scenario:orders}': ['p(95)<500'],
    checks: ['rate>0.99'],
    dropped_iterations: ['count<1'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

interface Data {
  runId: string;
  hotIds: number[];
  catalogIds: number[];
}

function createProducts(prefix: string, count: number, stock: number): number[] {
  const ids: number[] = [];
  for (let start = 0; start < count; start += 50) {
    const requests = Array.from({ length: Math.min(50, count - start) }, (_, offset) => {
      const n = start + offset;
      return {
        method: 'POST',
        url: PRODUCTS,
        body: JSON.stringify({
          productToken: `${prefix}${n}`,
          name: `Load test product ${n}`,
          price: `${(n % 500) + 1}.99`,
          stock,
        }),
        params: params('POST /api/v1/products'),
      };
    });
    for (const response of http.batch(requests)) {
      if (response.status !== 201)
        fail(`setup: create answered ${response.status}: ${JSON.stringify(response.body)}`);
      ids.push(response.json('id') as number);
    }
  }
  return ids;
}

function deleteProducts(ids: number[]): void {
  for (let start = 0; start < ids.length; start += 50) {
    http.batch(
      ids.slice(start, start + 50).map((id) => ({
        method: 'DELETE',
        url: `${PRODUCTS}/${id}`,
        params: params('DELETE /api/v1/products/:id'),
      })),
    );
  }
}

/** Creates the products the scenarios use. Runs once, before the load starts. */
export function setup(): Data {
  const runId = Date.now().toString(36);
  return {
    runId,
    hotIds: createProducts(`LOAD-${runId}-H`, HOT_PRODUCTS, 1_000_000),
    catalogIds: createProducts(`LOAD-${runId}-C`, CATALOG_PRODUCTS, 100),
  };
}

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

export function browse(data: Data): void {
  if (Math.random() < 0.5) {
    const page = 1 + Math.floor(Math.random() * 10);
    const response = http.get(
      `${PRODUCTS}?page=${page}&limit=20&sortBy=${pick(SORT_FIELDS)}&order=asc`,
      params('GET /api/v1/products'),
    );
    check(response, { 'list answers 200': (r) => r.status === 200 });
  } else {
    const response = http.get(
      `${PRODUCTS}/${pick(data.catalogIds)}`,
      params('GET /api/v1/products/:id'),
    );
    check(response, { 'get answers 200': (r) => r.status === 200 });
  }
}

export function orders(data: Data): void {
  const response = http.patch(
    `${PRODUCTS}/${pick(data.hotIds)}/stock`,
    JSON.stringify({ delta: -1 }),
    params('PATCH /api/v1/products/:id/stock'),
  );
  check(response, {
    'stock change answers 200 or 409': (r) => r.status === 200 || r.status === 409,
  });
}

export function catalog(data: Data): void {
  const created = http.post(
    PRODUCTS,
    JSON.stringify({
      productToken: `LOAD-${data.runId}-W${__VU}-${__ITER}`,
      name: 'Load test write',
      price: 9.99,
      stock: 1,
    }),
    params('POST /api/v1/products'),
  );
  if (!check(created, { 'create answers 201': (r) => r.status === 201 })) return;

  const location = `${BASE_URL}${created.headers.Location}`;
  check(http.get(location, params('GET /api/v1/products/:id')), {
    'read answers 200': (r) => r.status === 200,
  });
  check(http.del(location, null, params('DELETE /api/v1/products/:id')), {
    'delete answers 204': (r) => r.status === 204,
  });
}

/** Deletes the products of setup(), so a run leaves the database as it found it. */
export function teardown(data: Data): void {
  deleteProducts([...data.hotIds, ...data.catalogIds]);
}
