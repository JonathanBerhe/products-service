import { generateKeyPairSync } from 'node:crypto';
import type { AuthenticationRegistry, JwtClaims } from '@nestjs/authentication';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfig, AuthConfig } from '../../config/configuration.js';
import { JwtAuthProvider, verifierOptions } from './jwt-auth.provider.js';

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

function createProvider(): TestableProvider {
  const registry = { registerProvider: vi.fn() };
  const config = { get: vi.fn().mockReturnValue(authConfig) };
  return new TestableProvider(
    registry as unknown as AuthenticationRegistry,
    config as unknown as ConfigService<AppConfig, true>,
  );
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
  it('maps verified claims to a principal', () => {
    const provider = createProvider();
    expect(
      provider.map({ sub: 'alice', scope: 'products:read products:write', azp: 'web-app' }),
    ).toEqual({
      subject: 'alice',
      scopes: new Set(['products:read', 'products:write']),
      clientId: 'web-app',
    });
  });

  it('rejects a token without a subject', () => {
    const provider = createProvider();
    expect(provider.map({ scope: 'products:read' })).toBeNull();
    expect(provider.map({ sub: '' })).toBeNull();
  });
});
