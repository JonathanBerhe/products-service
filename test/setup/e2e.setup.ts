import 'reflect-metadata';
import { inject } from 'vitest';
import { TEST_AUDIENCE, TEST_ISSUER } from '../utils/tokens.js';

const database = inject('database');
const { publicKey } = inject('jwtKeys');

// The app reads only the real environment in tests (no .env file), so set all of it here.
for (const key of [
  'AUTH_JWT_PUBLIC_KEY_FILE',
  'AUTH_JWKS_URI',
  'DB_MIGRATION_USER',
  'DB_MIGRATION_PASSWORD',
]) {
  delete process.env[key];
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  LOG_FORMAT: 'json',
  SWAGGER_ENABLED: 'true',
  CORS_ORIGINS: '',
  RATE_LIMIT_MAX: '100000',
  OTEL_SDK_DISABLED: 'true',
  DB_HOST: database.host,
  DB_PORT: String(database.port),
  DB_NAME: database.name,
  DB_USER: database.user,
  DB_PASSWORD: database.password,
  DB_SSL_MODE: 'required',
  DB_CONNECT_RETRY_ATTEMPTS: '0',
  AUTH_JWT_ISSUER: TEST_ISSUER,
  AUTH_JWT_AUDIENCE: TEST_AUDIENCE,
  AUTH_JWT_PUBLIC_KEY: publicKey,
});
