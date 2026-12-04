import { createHmac } from 'node:crypto';
import { JwtSigner, type Duration } from '@nestjs/authentication';
import { inject } from 'vitest';
import { generateRsaKeyPair } from '../../scripts/lib/dev-keys.js';

export const TEST_ISSUER = 'https://issuer.integration.test';
export const TEST_AUDIENCE = 'products-service';

export interface TokenOptions {
  scope?: string;
  sub?: string | null;
  issuer?: string;
  audience?: string;
  ttl?: Duration;
  /** Signs with this private key instead of the trusted one. */
  privateKey?: string;
  /** Clock of the signer, to mint already expired tokens. */
  issuedAt?: number;
}

/** Signs an RS256 access token, as the identity provider would. */
export function signToken(options: TokenOptions = {}): string {
  const signer = new JwtSigner({
    key: options.privateKey ?? inject('jwtKeys').privateKey,
    issuer: options.issuer ?? TEST_ISSUER,
    audience: options.audience ?? TEST_AUDIENCE,
    ttl: options.ttl ?? '5m',
    ...(options.issuedAt === undefined ? {} : { now: () => options.issuedAt! }),
  });
  const sub = options.sub === undefined ? 'integration-user' : options.sub;
  return signer.sign({
    ...(sub === null ? {} : { sub }),
    ...(options.scope === undefined ? {} : { scope: options.scope }),
  });
}

export const readWriteToken = (): string => signToken({ scope: 'products:read products:write' });
export const readOnlyToken = (): string => signToken({ scope: 'products:read' });
export const writeOnlyToken = (): string => signToken({ scope: 'products:write' });

/** A valid token signed by a key the service does not trust. */
export const foreignToken = (): string =>
  signToken({ scope: 'products:read', privateKey: generateRsaKeyPair().privateKey });

const base64url = (value: object | string): string =>
  Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

/**
 * Algorithm confusion attack: an HS256 token whose HMAC secret is the service's public key.
 * A verifier that trusted the `alg` header would accept it.
 */
export function hs256TokenSignedWithPublicKey(): string {
  const header = base64url({ alg: 'HS256', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = base64url({
    iss: TEST_ISSUER,
    aud: TEST_AUDIENCE,
    sub: 'attacker',
    scope: 'products:read products:write',
    iat: now,
    exp: now + 300,
  });
  const signature = createHmac('sha256', inject('jwtKeys').publicKey)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

/** An unsigned token (`alg: none`). */
export function unsignedToken(): string {
  const now = Math.floor(Date.now() / 1000);
  return `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({
    iss: TEST_ISSUER,
    aud: TEST_AUDIENCE,
    sub: 'attacker',
    scope: 'products:read products:write',
    exp: now + 300,
  })}.`;
}
