import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '../utils/test-app.js';
import {
  foreignToken,
  hs256TokenSignedWithPublicKey,
  readOnlyToken,
  readWriteToken,
  signToken,
  unsignedToken,
  writeOnlyToken,
} from '../utils/tokens.js';

const PRODUCTS = '/api/v1/products';

describe('Authentication and authorization (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
    await t.reset();
  });

  afterAll(async () => {
    await t.close();
  });

  it('answers 401 MISSING_CREDENTIALS with a Bearer challenge when no token is sent', async () => {
    const response = await request(t.server).get(PRODUCTS).expect(401);
    expect(response.headers['www-authenticate']).toBe('Bearer realm="products-service"');
    expect(response.body).toMatchObject({ status: 401, code: 'MISSING_CREDENTIALS' });
  });

  it.each([
    ['a token signed by an untrusted key', foreignToken],
    [
      'an expired token',
      () => signToken({ scope: 'products:read', ttl: '1m', issuedAt: Date.now() - 3_600_000 }),
    ],
    [
      'a token for another audience',
      () => signToken({ scope: 'products:read', audience: 'billing-service' }),
    ],
    [
      'a token from another issuer',
      () => signToken({ scope: 'products:read', issuer: 'https://evil.test' }),
    ],
    ['a token without a subject', () => signToken({ scope: 'products:read', sub: null })],
    [
      'an HS256 token signed with the public key (algorithm confusion)',
      hs256TokenSignedWithPublicKey,
    ],
    ['an unsigned token (alg none)', unsignedToken],
    ['a malformed token', () => 'not.a.jwt'],
  ])('rejects %s with 401 invalid_token', async (_case, token) => {
    const response = await request(t.server)
      .get(PRODUCTS)
      .set('Authorization', `Bearer ${token()}`)
      .expect(401);
    expect(response.headers['www-authenticate']).toContain('error="invalid_token"');
    expect(response.body.status).toBe(401);
  });

  describe('scopes', () => {
    const body = { productToken: 'SCOPE-1', name: 'Scoped', price: 1, stock: 1 };

    it('lets a products:read token read but not write', async () => {
      const auth = `Bearer ${readOnlyToken()}`;
      await request(t.server).get(PRODUCTS).set('Authorization', auth).expect(200);
      const response = await request(t.server)
        .post(PRODUCTS)
        .set('Authorization', auth)
        .send(body)
        .expect(403);
      expect(response.body).toMatchObject({ status: 403, code: 'FORBIDDEN' });
      await request(t.server)
        .patch(`${PRODUCTS}/1/stock`)
        .set('Authorization', auth)
        .send({ delta: 1 })
        .expect(403);
      await request(t.server).delete(`${PRODUCTS}/1`).set('Authorization', auth).expect(403);
    });

    it('lets a products:write token write but not read', async () => {
      const auth = `Bearer ${writeOnlyToken()}`;
      await request(t.server).post(PRODUCTS).set('Authorization', auth).send(body).expect(201);
      await request(t.server).get(PRODUCTS).set('Authorization', auth).expect(403);
      await request(t.server).get(`${PRODUCTS}/1`).set('Authorization', auth).expect(403);
    });

    it('denies a token without scopes', async () => {
      await request(t.server)
        .get(PRODUCTS)
        .set('Authorization', `Bearer ${signToken()}`)
        .expect(403);
    });

    it('checks authorization before validation, so a forbidden caller learns nothing', async () => {
      await request(t.server)
        .post(PRODUCTS)
        .set('Authorization', `Bearer ${readOnlyToken()}`)
        .send({ invalid: true })
        .expect(403);
    });
  });

  it('keeps the operational endpoints public', async () => {
    await request(t.server).get('/health/live').expect(200);
    await request(t.server).get('/health/ready').expect(200);
    await request(t.server).get('/metrics').expect(200);
  });

  it('accepts a valid read-write token', async () => {
    await request(t.server)
      .get(PRODUCTS)
      .set('Authorization', `Bearer ${readWriteToken()}`)
      .expect(200);
  });
});
