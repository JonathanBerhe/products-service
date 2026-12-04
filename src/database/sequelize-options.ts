import type { Options } from 'sequelize';
import type { DatabaseConfig } from '../config/configuration.js';

/** mysql2 TLS options for each DB_SSL_MODE. */
function tlsOptions(ssl: DatabaseConfig['ssl']): Record<string, unknown> {
  switch (ssl.mode) {
    case 'disabled':
      return {};
    case 'required':
      // Encrypted, server certificate not checked. Also lets caching_sha2_password send the
      // password inside TLS, so mysql2 never needs to fetch the server RSA key in clear text.
      return { ssl: { rejectUnauthorized: false } };
    case 'verify':
      return { ssl: { ca: ssl.ca, rejectUnauthorized: true } };
    default: {
      const unknownMode: never = ssl.mode;
      throw new Error(`Unknown DB_SSL_MODE: ${String(unknownMode)}`);
    }
  }
}

export interface Credentials {
  user: string;
  password: string;
}

/**
 * Connection options shared by the application and the migration command, so both talk to
 * MySQL the same way (UTC, exact decimals, same pool limits).
 */
export function buildSequelizeOptions(
  db: DatabaseConfig,
  credentials: Credentials = { user: db.user, password: db.password },
  logger?: (sql: string, durationMs?: number) => void,
): Options {
  return {
    dialect: 'mysql',
    host: db.host,
    port: db.port,
    database: db.name,
    username: credentials.user,
    password: credentials.password,
    // Store and read every timestamp in UTC, whatever the server or container time zone is.
    timezone: '+00:00',
    pool: {
      min: db.pool.min,
      max: db.pool.max,
      acquire: db.pool.acquireTimeoutMs,
      idle: db.pool.idleMs,
    },
    dialectOptions: {
      ...tlsOptions(db.ssl),
      connectTimeout: 10_000,
      // Keep DECIMAL columns as strings: JavaScript numbers cannot hold every decimal exactly.
      decimalNumbers: false,
      supportBigNumbers: true,
      bigNumberStrings: true,
    },
    define: {
      timestamps: true,
      freezeTableName: true,
    },
    benchmark: logger !== undefined,
    logging: logger ? (sql: string, timing?: number) => logger(sql, timing) : false,
  };
}
