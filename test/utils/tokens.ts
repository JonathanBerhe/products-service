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
  /** Clock of the signer, to create tokens that are already expired. */
  issuedAt?: number;
}

/** Signs an RS256 access token, like the identity provider does. */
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

/** Claims of the forged tokens below: only the signature makes them invalid. */
const ATTACKER_CLAIMS = {
  iss: TEST_ISSUER,
  aud: TEST_AUDIENCE,
  sub: 'attacker',
  scope: 'products:read products:write',
};
const FORGED_TOKEN_TTL_SECONDS = 300;
const nowInSeconds = (): number => Math.floor(Date.now() / 1000);

/**
 * Algorithm confusion attack: an HS256 token with the public key of the service as HMAC secret.
 * A verifier that trusts the `alg` header accepts it.
 */
export function hs256TokenSignedWithPublicKey(): string {
  const header = base64url({ alg: 'HS256', typ: 'JWT' });
  const now = nowInSeconds();
  const payload = base64url({ ...ATTACKER_CLAIMS, iat: now, exp: now + FORGED_TOKEN_TTL_SECONDS });
  const signature = createHmac('sha256', inject('jwtKeys').publicKey)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

/** An unsigned token (`alg: none`). */
export function unsignedToken(): string {
  const header = base64url({ alg: 'none', typ: 'JWT' });
  const payload = base64url({ ...ATTACKER_CLAIMS, exp: nowInSeconds() + FORGED_TOKEN_TTL_SECONDS });
  return `${header}.${payload}.`;
}
