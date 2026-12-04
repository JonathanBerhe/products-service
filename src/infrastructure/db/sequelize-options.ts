import type { Options } from 'sequelize';
import type { DatabaseConfig } from '../../config/configuration.js';

const CONNECT_TIMEOUT_MS = 10_000;

/** mysql2 TLS options for each DB_SSL_MODE. */
function tlsOptions(ssl: DatabaseConfig['ssl']): Record<string, unknown> {
  switch (ssl.mode) {
    case 'disabled':
      return {};
    case 'required':
      // Accepts any server certificate. caching_sha2_password then sends the password over TLS,
      // so mysql2 never fetches the server RSA key in clear text.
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
 * Connection options of the app and the database commands, so that all of them use MySQL the
 * same way (UTC, exact decimals, same pool limits).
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
    // All timestamps are UTC, whatever the time zone of the server or container.
    timezone: '+00:00',
    pool: {
      min: db.pool.min,
      max: db.pool.max,
      acquire: db.pool.acquireTimeoutMs,
      idle: db.pool.idleMs,
    },
    dialectOptions: {
      ...tlsOptions(db.ssl),
      connectTimeout: CONNECT_TIMEOUT_MS,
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
