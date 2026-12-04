import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfiguration, loadDatabaseConfiguration } from './configuration.js';
import { EnvironmentValidationError, NodeEnv } from './env.validation.js';

const PEM = '-----BEGIN PUBLIC KEY-----\nMIIB\n-----END PUBLIC KEY-----\n';

const tempDir = mkdtempSync(join(tmpdir(), 'cfg-'));
afterAll(() => rmSync(tempDir, { recursive: true, force: true }));

const baseEnv = (overrides: Record<string, string | undefined> = {}) => ({
  DB_USER: 'app',
  DB_PASSWORD: 'secret',
  AUTH_JWT_ISSUER: 'https://issuer.test',
  AUTH_JWT_AUDIENCE: 'products-service',
  AUTH_JWT_PUBLIC_KEY: PEM,
  ...overrides,
});

const problemsOf = (fn: () => unknown): string[] => {
  try {
    fn();
  } catch (error) {
    if (error instanceof EnvironmentValidationError) return error.problems;
    throw error;
  }
  throw new Error('expected an EnvironmentValidationError');
};

describe('loadConfiguration', () => {
  it('applies safe defaults to a minimal environment', () => {
    const config = loadConfiguration(baseEnv());

    expect(config.app).toMatchObject({
      env: NodeEnv.Development,
      port: 3000,
      trustProxy: false,
      corsOrigins: [],
      swaggerEnabled: true,
    });
    expect(config.database).toMatchObject({
      host: 'localhost',
      port: 3306,
      name: 'ecommerce',
      migrationUser: 'app',
      migrationPassword: 'secret',
      ssl: { mode: 'required' },
    });
    expect(config.auth).toEqual({
      issuer: 'https://issuer.test',
      audience: 'products-service',
      keySource: { kind: 'publicKey', pem: PEM },
      algorithms: ['RS256'],
      clockTolerance: '30s',
    });
  });

  it('parses numbers, booleans and lists from strings', () => {
    const config = loadConfiguration(
      baseEnv({
        PORT: '8080',
        SWAGGER_ENABLED: 'false',
        CORS_ORIGINS: 'https://a.test, https://b.test',
        TRUST_PROXY: '1',
        DB_POOL_MAX: '25',
        AUTH_JWT_ALGORITHMS: 'RS256,ES256',
      }),
    );
    expect(config.app.port).toBe(8080);
    expect(config.app.swaggerEnabled).toBe(false);
    expect(config.app.corsOrigins).toEqual(['https://a.test', 'https://b.test']);
    expect(config.app.trustProxy).toBe(1);
    expect(config.database.pool.max).toBe(25);
    expect(config.auth.algorithms).toEqual(['RS256', 'ES256']);
  });

  it('turns escaped newlines of a single-line PEM into real ones', () => {
    const config = loadConfiguration(baseEnv({ AUTH_JWT_PUBLIC_KEY: 'line1\\nline2' }));
    expect(config.auth.keySource).toEqual({ kind: 'publicKey', pem: 'line1\nline2' });
  });

  it('reads the public key from a file', () => {
    const file = join(tempDir, 'key.pem');
    writeFileSync(file, PEM);
    const config = loadConfiguration(
      baseEnv({ AUTH_JWT_PUBLIC_KEY: undefined, AUTH_JWT_PUBLIC_KEY_FILE: file }),
    );
    expect(config.auth.keySource).toEqual({ kind: 'publicKey', pem: PEM });
  });

  it('accepts a JWKS URL instead of a key', () => {
    const config = loadConfiguration(
      baseEnv({ AUTH_JWT_PUBLIC_KEY: undefined, AUTH_JWKS_URI: 'https://idp.test/jwks.json' }),
    );
    expect(config.auth.keySource).toEqual({ kind: 'jwks', uri: 'https://idp.test/jwks.json' });
  });

  it('lists every invalid variable at once', () => {
    const problems = problemsOf(() =>
      loadConfiguration({ PORT: 'abc', LOG_LEVEL: 'loud', AUTH_JWT_PUBLIC_KEY: PEM }),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('PORT'),
        expect.stringContaining('LOG_LEVEL'),
        expect.stringContaining('DB_USER'),
        expect.stringContaining('AUTH_JWT_ISSUER'),
      ]),
    );
  });

  it.each([
    ['no key source', { AUTH_JWT_PUBLIC_KEY: undefined }, 'Set exactly one'],
    ['two key sources', { AUTH_JWKS_URI: 'https://idp.test/jwks' }, 'Set exactly one'],
    [
      'an unreadable key file',
      { AUTH_JWT_PUBLIC_KEY: undefined, AUTH_JWT_PUBLIC_KEY_FILE: '/nope.pem' },
      'npm run setup',
    ],
    ['a symmetric algorithm', { AUTH_JWT_ALGORITHMS: 'HS256' }, 'AUTH_JWT_ALGORITHMS'],
    ['an invalid duration', { AUTH_JWT_CLOCK_TOLERANCE: 'soon' }, 'AUTH_JWT_CLOCK_TOLERANCE'],
    ['verify TLS without a CA', { DB_SSL_MODE: 'verify' }, 'DB_SSL_CA_FILE'],
  ])('rejects %s', (_case, overrides, message) => {
    const problems = problemsOf(() => loadConfiguration(baseEnv(overrides)));
    expect(problems.join(' ')).toContain(message);
  });

  it('loads the CA certificate for DB_SSL_MODE=verify', () => {
    const file = join(tempDir, 'ca.pem');
    writeFileSync(file, 'CA');
    const config = loadConfiguration(baseEnv({ DB_SSL_MODE: 'verify', DB_SSL_CA_FILE: file }));
    expect(config.database.ssl).toEqual({ mode: 'verify', ca: 'CA' });
  });
});

describe('loadDatabaseConfiguration', () => {
  it('needs only the database variables', () => {
    const db = loadDatabaseConfiguration({
      DB_USER: 'app',
      DB_PASSWORD: 'secret',
      DB_MIGRATION_USER: 'migrator',
      DB_MIGRATION_PASSWORD: 'other',
    });
    expect(db).toMatchObject({
      user: 'app',
      migrationUser: 'migrator',
      migrationPassword: 'other',
    });
  });
});
