import { describe, expect, it, vi } from 'vitest';
import type { DatabaseConfig } from '../../config/configuration.js';
import { buildSequelizeOptions } from './sequelize-options.js';

const db: DatabaseConfig = {
  host: 'mysql',
  port: 3306,
  name: 'ecommerce',
  user: 'app',
  password: 'app-secret',
  migrationUser: 'migrator',
  migrationPassword: 'migrator-secret',
  pool: { min: 0, max: 10, acquireTimeoutMs: 10_000, idleMs: 10_000 },
  connectRetry: { attempts: 10, delayMs: 3_000 },
  logQueries: false,
  ssl: { mode: 'required' },
};

describe('buildSequelizeOptions', () => {
  it('connects in UTC, keeps decimals exact and sizes the pool', () => {
    const options = buildSequelizeOptions(db);
    expect(options).toMatchObject({
      dialect: 'mysql',
      host: 'mysql',
      database: 'ecommerce',
      username: 'app',
      password: 'app-secret',
      timezone: '+00:00',
      pool: { min: 0, max: 10, acquire: 10_000, idle: 10_000 },
      logging: false,
    });
    expect(options.dialectOptions).toMatchObject({ decimalNumbers: false });
  });

  it('uses other credentials when asked (migrations)', () => {
    const options = buildSequelizeOptions(db, { user: 'migrator', password: 'migrator-secret' });
    expect(options).toMatchObject({ username: 'migrator', password: 'migrator-secret' });
  });

  it.each([
    [{ mode: 'disabled' as const }, undefined],
    [{ mode: 'required' as const }, { rejectUnauthorized: false }],
    [
      { mode: 'verify' as const, ca: 'CA' },
      { ca: 'CA', rejectUnauthorized: true },
    ],
  ])('maps DB_SSL_MODE %j to the mysql2 TLS options', (ssl, expected) => {
    const options = buildSequelizeOptions({ ...db, ssl });
    expect((options.dialectOptions as { ssl?: unknown }).ssl).toEqual(expected);
  });

  it('forwards SQL and timing to the logger when one is given', () => {
    const logger = vi.fn();
    const options = buildSequelizeOptions(db, undefined, logger);
    expect(options.benchmark).toBe(true);
    (options.logging as (sql: string, timing?: number) => void)('SELECT 1', 3);
    expect(logger).toHaveBeenCalledWith('SELECT 1', 3);
  });
});
