// class-transformer reads decorator metadata. The CLI commands run without Nest, which loads it.
import 'reflect-metadata';
import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
  validateSync,
  type ValidationError,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const DB_SSL_MODES = ['disabled', 'required', 'verify'] as const;
export type DbSslMode = (typeof DB_SSL_MODES)[number];

export const LOG_FORMATS = ['json', 'pretty'] as const;
export type LogFormat = (typeof LOG_FORMATS)[number];

/** Environment strings are never JSON booleans: accept exactly "true" and "false". */
const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return value;
};

const emptyToUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/** Variables the database commands (migrate, seed) need. The API needs them too. */
export class DatabaseEnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsString()
  DB_HOST = 'localhost';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65_535)
  DB_PORT = 3306;

  @IsString()
  DB_NAME = 'ecommerce';

  @IsString()
  @MinLength(1)
  DB_USER: string;

  @IsString()
  DB_PASSWORD: string;

  /** Credentials with DDL rights. Only the migration command uses them. Defaults to DB_USER. */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  DB_MIGRATION_USER?: string;

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  DB_MIGRATION_PASSWORD?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  DB_POOL_MIN = 0;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  DB_POOL_MAX = 10;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  DB_POOL_ACQUIRE_TIMEOUT_MS = 10_000;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  DB_POOL_IDLE_MS = 10_000;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  DB_CONNECT_RETRY_ATTEMPTS = 10;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  DB_CONNECT_RETRY_DELAY_MS = 3_000;

  @Transform(toBoolean)
  @IsBoolean()
  DB_LOG_QUERIES = false;

  /**
   * TLS to MySQL. "required" encrypts without checking the server certificate (local stacks with
   * self-signed certificates). "verify" also checks it against DB_SSL_CA_FILE: use it in production.
   */
  @IsIn(DB_SSL_MODES)
  DB_SSL_MODE: DbSslMode = 'required';

  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  DB_SSL_CA_FILE?: string;
}

/**
 * Every environment variable the service reads, with its type, its limits and its default.
 * The application refuses to start when one of them is wrong (fail fast).
 */
export class EnvironmentVariables extends DatabaseEnvironmentVariables {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65_535)
  PORT = 3000;

  @IsString()
  HOST = '0.0.0.0';

  @IsIn(LOG_LEVELS)
  LOG_LEVEL: LogLevel = 'info';

  @IsIn(LOG_FORMATS)
  LOG_FORMAT: LogFormat = 'json';

  /** Express "trust proxy" value: "false", "true", a hop count, or a list of subnets. */
  @IsString()
  TRUST_PROXY = 'false';

  /** Comma-separated list of allowed browser origins. Empty disables CORS. */
  @IsString()
  CORS_ORIGINS = '';

  @Transform(toBoolean)
  @IsBoolean()
  SWAGGER_ENABLED = true;

  @IsString()
  BODY_LIMIT = '100kb';

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  RATE_LIMIT_TTL_MS = 60_000;

  @Type(() => Number)
  @IsInt()
  @IsPositive()
  RATE_LIMIT_MAX = 300;

  /** How long the service keeps serving after SIGTERM while the readiness probe reports "shutting down". */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  SHUTDOWN_GRACE_MS = 0;

  @IsString()
  @MinLength(1)
  AUTH_JWT_ISSUER: string;

  @IsString()
  @MinLength(1)
  AUTH_JWT_AUDIENCE: string;

  /** PEM text of the issuer's public key. One of the three key sources is required. */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  AUTH_JWT_PUBLIC_KEY?: string;

  /** Path to a PEM file with the issuer's public key (for example a Docker secret). */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  AUTH_JWT_PUBLIC_KEY_FILE?: string;

  /** JWKS URL of the identity provider. HTTPS is required, except on localhost. */
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsUrl({ require_tld: false, protocols: ['https', 'http'] })
  AUTH_JWKS_URI?: string;

  /** Comma-separated JWS algorithms the service accepts. */
  @IsString()
  AUTH_JWT_ALGORITHMS = 'RS256';

  @IsString()
  AUTH_JWT_CLOCK_TOLERANCE = '30s';
}

export class EnvironmentValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
    this.name = 'EnvironmentValidationError';
  }
}

const describe = (errors: ValidationError[]): string[] =>
  errors.flatMap((error) => Object.values(error.constraints ?? {}).map((message) => message));

function validateWith<T extends object>(schema: new () => T, raw: Record<string, unknown>): T {
  const env = plainToInstance(schema, raw, { exposeDefaultValues: true });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length > 0) {
    throw new EnvironmentValidationError(describe(errors));
  }
  return env;
}

export const validateEnvironment = (raw: Record<string, unknown>): EnvironmentVariables =>
  validateWith(EnvironmentVariables, raw);

export const validateDatabaseEnvironment = (
  raw: Record<string, unknown>,
): DatabaseEnvironmentVariables => validateWith(DatabaseEnvironmentVariables, raw);
