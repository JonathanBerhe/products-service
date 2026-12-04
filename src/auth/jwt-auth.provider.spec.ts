import { generateKeyPairSync } from 'node:crypto';
import type { AuthenticationRegistry, JwtClaims } from '@nestjs/authentication';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig, AuthConfig } from '../config/configuration.js';
import { JwtAuthProvider, verifierOptions } from './jwt-auth.provider.js';
import { hasScope, parseScopes, Scope } from './principal.js';

const { publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const authConfig: AuthConfig = {
  issuer: 'https://issuer.test',
  audience: 'products-service',
  keySource: { kind: 'publicKey', pem: publicKey },
  algorithms: ['RS256'],
  clockTolerance: '30s',
};

class TestableProvider extends JwtAuthProvider {
  map(claims: JwtClaims) {
    return this.validate(claims);
  }
}

function createProvider() {
  const registry = { registerProvider: vi.fn() };
  const config = { get: vi.fn().mockReturnValue(authConfig) };
  const provider = new TestableProvider(
    registry as unknown as AuthenticationRegistry,
    config as unknown as ConfigService<AppConfig, true>,
  );
  return { provider, registry };
}

describe('verifierOptions', () => {
  it('pins issuer, audience, algorithms and the required claims', () => {
    expect(verifierOptions(authConfig)).toEqual({
      realm: 'products-service',
      key: publicKey,
      issuer: 'https://issuer.test',
      audience: 'products-service',
      algorithms: ['RS256'],
      clockTolerance: '30s',
      required: ['exp', 'sub'],
    });
  });

  it('uses the JWKS URL when configured', () => {
    const options = verifierOptions({
      ...authConfig,
      keySource: { kind: 'jwks', uri: 'https://idp.test/jwks.json' },
    });
    expect(options.jwks).toBe('https://idp.test/jwks.json');
    expect(options.key).toBeUndefined();
  });
});

describe('JwtAuthProvider', () => {
  it('registers itself with the authentication registry', () => {
    const { provider, registry } = createProvider();
    expect(registry.registerProvider).toHaveBeenCalledWith(provider);
  });

  it('maps verified claims to a principal', () => {
    const { provider } = createProvider();
    expect(
      provider.map({ sub: 'alice', scope: 'products:read products:write', azp: 'web-app' }),
    ).toEqual({
      subject: 'alice',
      scopes: new Set(['products:read', 'products:write']),
      clientId: 'web-app',
    });
  });

  it('rejects a token without a subject', () => {
    const { provider } = createProvider();
    expect(provider.map({ scope: 'products:read' })).toBeNull();
    expect(provider.map({ sub: '' })).toBeNull();
  });
});

describe('scopes', () => {
  it('reads the space-separated scope claim and the scp array', () => {
    expect(parseScopes('a b  c', ['d', 42])).toEqual(new Set(['a', 'b', 'c', 'd']));
    expect(parseScopes(['x', 'y'])).toEqual(new Set(['x', 'y']));
    expect(parseScopes(undefined)).toEqual(new Set());
  });

  it('checks a scope on a principal or a guest', () => {
    const principal = { subject: 's', scopes: new Set([Scope.ProductsRead]) };
    expect(hasScope(principal, Scope.ProductsRead)).toBe(true);
    expect(hasScope(principal, Scope.ProductsWrite)).toBe(false);
    expect(hasScope(null, Scope.ProductsRead)).toBe(false);
  });
});
