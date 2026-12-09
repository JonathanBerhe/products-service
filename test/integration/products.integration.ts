import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../utils/test-app.js';
import { readWriteToken } from '../utils/tokens.js';

const PRODUCTS = '/api/v1/products';
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('Products API', () => {
  let t: TestApp;
  let auth: string;

  const api = () => request(t.server);
  const createProduct = (body: object) =>
    api().post(PRODUCTS).set('Authorization', auth).send(body);
  const getProduct = (id: number | string = 1) =>
    api().get(`${PRODUCTS}/${id}`).set('Authorization', auth);
  const listProducts = (query?: object) => {
    const list = api().get(PRODUCTS).set('Authorization', auth);
    return query === undefined ? list : list.query(query);
  };
  const patchStock = (body: object, id = 1) =>
    api().patch(`${PRODUCTS}/${id}/stock`).set('Authorization', auth).send(body);
  const deleteProduct = (id: number) =>
    api().delete(`${PRODUCTS}/${id}`).set('Authorization', auth);
  const seed = async (count: number, prefix = 'SKU') => {
    for (let i = 1; i <= count; i++) {
      const padded = String(i).padStart(3, '0');
      // Sequential on purpose: the default sort is by creation time, so the order must be known.
      // eslint-disable-next-line no-await-in-loop
      await createProduct({
        productToken: `${prefix}-${padded}`,
        name: `Product ${padded}`,
        price: i + 0.5,
        stock: i,
      }).expect(201);
    }
  };

  beforeAll(async () => {
    t = await createTestApp();
    auth = `Bearer ${readWriteToken()}`;
  });

  afterAll(async () => {
    await t.close();
  });

  beforeEach(async () => {
    await t.reset();
  });

  it('runs the full lifecycle: create, read, list, update stock, delete', async () => {
    const created = await createProduct({
      productToken: 'MS-WL-002',
      name: 'Wireless Mouse',
      price: 24.99,
      stock: 340,
    }).expect(201);

    expect(created.headers.location).toBe(`${PRODUCTS}/1`);
    expect(created.body).toEqual({
      id: 1,
      productToken: 'MS-WL-002',
      name: 'Wireless Mouse',
      price: 24.99,
      stock: 340,
      createdAt: expect.stringMatching(ISO_DATE),
      updatedAt: expect.stringMatching(ISO_DATE),
    });

    await getProduct().expect(200, created.body);

    const list = await listProducts().expect(200);
    expect(list.body).toEqual({
      data: [created.body],
      meta: {
        page: 1,
        limit: 20,
        totalItems: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });

    const adjusted = await patchStock({ delta: -40 }).expect(200);
    expect(adjusted.body.stock).toBe(300);

    const set = await patchStock({ stock: 12 }).expect(200);
    expect(set.body.stock).toBe(12);

    await deleteProduct(1).expect(204, '');
    await getProduct().expect(404);
  });

  describe('POST /api/v1/products', () => {
    it('stores the price as integer cents and trims the name', async () => {
      // 4.35 * 100 is 434.99999999999994 in float arithmetic. The service must store 435.
      const response = await createProduct({
        productToken: 'P-1',
        name: '  Spaced  ',
        price: 4.35,
        stock: 0,
      }).expect(201);
      expect(response.body).toMatchObject({ name: 'Spaced', price: 4.35, stock: 0 });

      // A raw query returns BIGINT as text. The entity getter turns it into a number.
      const [rows] = await t.sequelize.query('SELECT priceCents, name FROM products WHERE id = 1');
      expect(rows).toEqual([{ priceCents: '435', name: 'Spaced' }]);
    });

    it('refuses a price sent as a string', async () => {
      const response = await createProduct({
        productToken: 'P-2',
        name: 'String price',
        price: '24.99',
        stock: 1,
      }).expect(400);
      expect(response.body.errors).toEqual([{ field: 'price', message: 'price must be a number' }]);
    });

    it('answers 409 PRODUCT_TOKEN_TAKEN for a duplicate productToken', async () => {
      await seed(1);
      const response = await createProduct({
        productToken: 'SKU-001',
        name: 'Other',
        price: 1,
        stock: 1,
      }).expect(409);

      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.body).toMatchObject({
        status: 409,
        code: 'PRODUCT_TOKEN_TAKEN',
        productToken: 'SKU-001',
        instance: PRODUCTS,
      });
    });

    it('treats productToken as case-sensitive', async () => {
      await createProduct({ productToken: 'abc', name: 'Lower', price: 1, stock: 1 }).expect(201);
      await createProduct({ productToken: 'ABC', name: 'Upper', price: 1, stock: 1 }).expect(201);
    });

    it('answers 400 VALIDATION_FAILED with one message per invalid field', async () => {
      const response = await createProduct({
        productToken: 'bad token',
        price: 19.999,
        stock: -1,
        unexpected: true,
      }).expect(400);

      expect(response.body.code).toBe('VALIDATION_FAILED');
      expect(response.body.errors).toEqual([
        { field: 'unexpected', message: 'property unexpected should not exist' },
        {
          field: 'productToken',
          message: 'productToken can contain only letters, digits, "-" and "_"',
        },
        { field: 'name', message: 'name should not be null or undefined' },
        { field: 'price', message: expect.stringContaining('at most 2 decimal places') },
        { field: 'stock', message: 'stock must not be less than 0' },
      ]);
    });
  });

  describe('GET /api/v1/products', () => {
    it('returns the requested page with metadata', async () => {
      await seed(25);
      const response = await listProducts({
        page: 2,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
      }).expect(200);

      expect(response.body.data).toHaveLength(10);
      expect(response.body.data[0].name).toBe('Product 011');
      expect(response.body.data[9].name).toBe('Product 020');
      expect(response.body.meta).toEqual({
        page: 2,
        limit: 10,
        totalItems: 25,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      });
    });

    it('sorts by price', async () => {
      await seed(10);
      const response = await listProducts({ sortBy: 'price', order: 'desc', limit: 2 }).expect(200);
      expect(response.body.data.map((p: { price: number }) => p.price)).toEqual([10.5, 9.5]);
    });

    it('lists the newest products first by default', async () => {
      await seed(3);
      const response = await listProducts().expect(200);
      expect(response.body.data.map((p: { id: number }) => p.id)).toEqual([3, 2, 1]);
    });

    it('filters by exact productToken', async () => {
      await seed(3);
      const response = await listProducts({ productToken: 'SKU-002' }).expect(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].productToken).toBe('SKU-002');
    });

    // The DTO unit tests cover every query rule. This test proves that the pipe validates queries.
    it('answers 400 for an invalid query string', async () => {
      const response = await listProducts({ limit: 101 }).expect(400);
      expect(response.body.errors).toEqual([
        { field: 'limit', message: 'limit must not be greater than 100' },
      ]);
    });
  });

  describe('GET /api/v1/products/:id', () => {
    it('answers 404 PRODUCT_NOT_FOUND for an unknown id', async () => {
      const response = await getProduct(999).expect(404);
      expect(response.body).toMatchObject({
        code: 'PRODUCT_NOT_FOUND',
        detail: 'Product 999 does not exist.',
      });
    });

    it('answers 400 for an id that is not a positive integer', async () => {
      const response = await getProduct('abc').expect(400);
      expect(response.body.errors).toEqual([
        { field: 'id', message: 'id must be a positive integer' },
      ]);
    });
  });

  describe('PATCH /api/v1/products/:id/stock', () => {
    beforeEach(async () => {
      await createProduct({ productToken: 'STOCK-1', name: 'Stocked', price: 5, stock: 10 }).expect(
        201,
      );
    });

    it('updates updatedAt but not createdAt', async () => {
      const before = await getProduct().expect(200);
      // Wait a few milliseconds, so the new updatedAt is later than the old one.
      await new Promise((resolve) => setTimeout(resolve, 5));
      const after = await patchStock({ delta: -1 }).expect(200);
      expect(after.body.createdAt).toBe(before.body.createdAt);
      expect(Date.parse(after.body.updatedAt)).toBeGreaterThan(Date.parse(before.body.updatedAt));
    });

    it('answers 409 INSUFFICIENT_STOCK and changes nothing when the stock would go negative', async () => {
      const response = await patchStock({ delta: -11 }).expect(409);
      expect(response.body).toMatchObject({
        code: 'INSUFFICIENT_STOCK',
        availableStock: 10,
        requestedDelta: -11,
      });
      const product = await getProduct().expect(200);
      expect(product.body.stock).toBe(10);
    });

    it('answers 422 STOCK_LIMIT_EXCEEDED above the INT maximum', async () => {
      await patchStock({ stock: 2_147_483_647 }).expect(200);
      const response = await patchStock({ delta: 1 }).expect(422);
      expect(response.body.code).toBe('STOCK_LIMIT_EXCEEDED');
    });

    it.each([
      [{ delta: -1 }, 'adjust'],
      [{ stock: 3 }, 'set'],
    ])('answers 404 for an unknown product (%j, %s)', async (body, _operation) => {
      const response = await patchStock(body, 999).expect(404);
      expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
    });

    it('never oversells under concurrent orders', async () => {
      // 25 clients each try to take 1 unit of the 10 in stock, at the same time.
      const responses = await Promise.all(
        Array.from({ length: 25 }, () => patchStock({ delta: -1 })),
      );
      const statuses = responses.map((response) => response.status);

      expect(statuses.filter((status) => status === 200)).toHaveLength(10);
      expect(statuses.filter((status) => status === 409)).toHaveLength(15);
      const product = await getProduct().expect(200);
      expect(product.body.stock).toBe(0);
    });

    it('loses no update when concurrent deltas add and remove units', async () => {
      const deltas = [5, -3, 7, -2, 4, -6, 1, -1, 3, -2];
      await Promise.all(deltas.map((delta) => patchStock({ delta }).expect(200)));
      const product = await getProduct().expect(200);
      expect(product.body.stock).toBe(10 + deltas.reduce((sum, delta) => sum + delta, 0));
    });
  });

  describe('DELETE /api/v1/products/:id', () => {
    it('answers 404 when the product does not exist', async () => {
      const response = await deleteProduct(42).expect(404);
      expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
    });
  });
});
