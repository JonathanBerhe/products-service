import { readFileSync } from 'node:fs';
import type { Duration, JwsAlgorithm } from '@nestjs/authentication';
import {
  EnvironmentValidationError,
  NodeEnv,
  type DbSslMode,
  validateDatabaseEnvironment,
  validateEnvironment,
  type DatabaseEnvironmentVariables,
  type LogFormat,
  type LogLevel,
} from './env.validation.js';

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  migrationUser: string;
  migrationPassword: string;
  pool: { min: number; max: number; acquireTimeoutMs: number; idleMs: number };
  connectRetry: { attempts: number; delayMs: number };
  logQueries: boolean;
  ssl: { mode: DbSslMode; ca?: string };
}

export type JwtKeySource = { kind: 'publicKey'; pem: string } | { kind: 'jwks'; uri: string };

export interface AuthConfig {
  issuer: string;
  audience: string;
  keySource: JwtKeySource;
  algorithms: JwsAlgorithm[];
  clockTolerance: Duration;
}

export interface AppConfig {
  app: {
    env: NodeEnv;
    port: number;
    host: string;
    trustProxy: boolean | number | string;
    corsOrigins: string[];
    swaggerEnabled: boolean;
    bodyLimit: string;
    shutdownGraceMs: number;
  };
  log: { level: LogLevel; format: LogFormat };
  rateLimit: { ttlMs: number; limit: number };
  database: DatabaseConfig;
  auth: AuthConfig;
}

const JWS_ALGORITHMS: readonly JwsAlgorithm[] = [
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
  'EdDSA',
];

const splitList = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

/** Express accepts a boolean, a hop count, or a string of trusted subnets. */
function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

const isJwsAlgorithm = (value: string): value is JwsAlgorithm =>
  (JWS_ALGORITHMS as readonly string[]).includes(value);

function parseAlgorithms(value: string): JwsAlgorithm[] {
  const listed = splitList(value);
  const algorithms = listed.filter(isJwsAlgorithm);
  if (listed.length === 0 || algorithms.length !== listed.length) {
    throw new EnvironmentValidationError([
      `AUTH_JWT_ALGORITHMS must list asymmetric algorithms from ${JWS_ALGORITHMS.join(', ')} (got "${value}")`,
    ]);
  }
  return algorithms;
}

const DURATION_PATTERN = /^\d+(ms|s|m|h|d|w)$/;
const isDuration = (value: string): value is Extract<Duration, string> =>
  DURATION_PATTERN.test(value);

function parseDuration(name: string, value: string): Duration {
  if (!isDuration(value)) {
    throw new EnvironmentValidationError([
      `${name} must be a duration such as 30s, 5m or 1h (got "${value}")`,
    ]);
  }
  return value;
}

function resolveKeySource(env: {
  AUTH_JWT_PUBLIC_KEY?: string;
  AUTH_JWT_PUBLIC_KEY_FILE?: string;
  AUTH_JWKS_URI?: string;
}): JwtKeySource {
  const configured = [
    env.AUTH_JWT_PUBLIC_KEY,
    env.AUTH_JWT_PUBLIC_KEY_FILE,
    env.AUTH_JWKS_URI,
  ].filter((value) => value !== undefined);
  if (configured.length !== 1) {
    throw new EnvironmentValidationError([
      'Set exactly one of AUTH_JWT_PUBLIC_KEY, AUTH_JWT_PUBLIC_KEY_FILE or AUTH_JWKS_URI',
    ]);
  }
  if (env.AUTH_JWKS_URI) {
    return { kind: 'jwks', uri: env.AUTH_JWKS_URI };
  }
  if (env.AUTH_JWT_PUBLIC_KEY_FILE) {
    try {
      return { kind: 'publicKey', pem: readFileSync(env.AUTH_JWT_PUBLIC_KEY_FILE, 'utf8') };
    } catch {
      throw new EnvironmentValidationError([
        `AUTH_JWT_PUBLIC_KEY_FILE points to "${env.AUTH_JWT_PUBLIC_KEY_FILE}", which cannot be read. For local development, run "npm run setup".`,
      ]);
    }
  }
  // Allow single-line values with escaped newlines, as many secret stores produce them.
  return { kind: 'publicKey', pem: env.AUTH_JWT_PUBLIC_KEY!.replace(/\\n/g, '\n') };
}

function mapDatabase(env: DatabaseEnvironmentVariables): DatabaseConfig {
  return {
    host: env.DB_HOST,
    port: env.DB_PORT,
    name: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    migrationUser: env.DB_MIGRATION_USER ?? env.DB_USER,
    migrationPassword: env.DB_MIGRATION_PASSWORD ?? env.DB_PASSWORD,
    pool: {
      min: env.DB_POOL_MIN,
      max: env.DB_POOL_MAX,
      acquireTimeoutMs: env.DB_POOL_ACQUIRE_TIMEOUT_MS,
      idleMs: env.DB_POOL_IDLE_MS,
    },
    connectRetry: {
      attempts: env.DB_CONNECT_RETRY_ATTEMPTS,
      delayMs: env.DB_CONNECT_RETRY_DELAY_MS,
    },
    logQueries: env.DB_LOG_QUERIES,
    ssl: resolveDatabaseSsl(env.DB_SSL_MODE, env.DB_SSL_CA_FILE),
  };
}

function resolveDatabaseSsl(mode: DbSslMode, caFile?: string): DatabaseConfig['ssl'] {
  if (mode !== 'verify') {
    return { mode };
  }
  if (!caFile) {
    throw new EnvironmentValidationError(['DB_SSL_MODE=verify needs DB_SSL_CA_FILE']);
  }
  try {
    return { mode, ca: readFileSync(caFile, 'utf8') };
  } catch {
    throw new EnvironmentValidationError([`DB_SSL_CA_FILE "${caFile}" cannot be read`]);
  }
}

/** Database settings only, for the migrate and seed commands. */
export function loadDatabaseConfiguration(
  raw: Record<string, unknown> = process.env,
): DatabaseConfig {
  return mapDatabase(validateDatabaseEnvironment(raw));
}

/** Validates the raw environment and maps it to the typed configuration tree the app injects. */
export function loadConfiguration(raw: Record<string, unknown> = process.env): AppConfig {
  const env = validateEnvironment(raw);
  return {
    app: {
      env: env.NODE_ENV,
      port: env.PORT,
      host: env.HOST,
      trustProxy: parseTrustProxy(env.TRUST_PROXY),
      corsOrigins: splitList(env.CORS_ORIGINS),
      swaggerEnabled: env.SWAGGER_ENABLED,
      bodyLimit: env.BODY_LIMIT,
      shutdownGraceMs: env.SHUTDOWN_GRACE_MS,
    },
    log: { level: env.LOG_LEVEL, format: env.LOG_FORMAT },
    rateLimit: { ttlMs: env.RATE_LIMIT_TTL_MS, limit: env.RATE_LIMIT_MAX },
    database: mapDatabase(env),
    auth: {
      issuer: env.AUTH_JWT_ISSUER,
      audience: env.AUTH_JWT_AUDIENCE,
      keySource: resolveKeySource(env),
      algorithms: parseAlgorithms(env.AUTH_JWT_ALGORITHMS),
      clockTolerance: parseDuration('AUTH_JWT_CLOCK_TOLERANCE', env.AUTH_JWT_CLOCK_TOLERANCE),
    },
  };
}
