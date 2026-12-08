import { MySqlContainer } from '@testcontainers/mysql';
import { Sequelize } from 'sequelize';
import type { TestProject } from 'vitest/node';
import { generateRsaKeyPair, type PemKeyPair } from '../../scripts/lib/dev-keys.js';
import type { DatabaseConfig } from '../../src/config/configuration.js';
import { createMigrator } from '../../src/infrastructure/db/migrator.js';
import { buildSequelizeOptions } from '../../src/infrastructure/db/sequelize-options.js';

/** Same image as compose.yaml, so the tests run against the production database version. */
const MYSQL_IMAGE = 'mysql:26.10.0';

export interface IntegrationDatabase {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
}

declare module 'vitest' {
  export interface ProvidedContext {
    database: IntegrationDatabase;
    jwtKeys: PemKeyPair;
  }
}

export function toDatabaseConfig(db: IntegrationDatabase): DatabaseConfig {
  return {
    host: db.host,
    port: db.port,
    name: db.name,
    user: db.user,
    password: db.password,
    migrationUser: db.user,
    migrationPassword: db.password,
    pool: { min: 0, max: 5, acquireTimeoutMs: 10_000, idleMs: 10_000 },
    connectRetry: { attempts: 0, delayMs: 0 },
    logQueries: false,
    ssl: { mode: 'required' },
  };
}

/** Starts MySQL once for the whole integration run and applies the real migrations. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const container = await new MySqlContainer(MYSQL_IMAGE)
    .withDatabase('ecommerce')
    .withUsername('products')
    .withUserPassword('products-integration-password')
    .start();

  const database: IntegrationDatabase = {
    host: container.getHost(),
    port: container.getPort(),
    name: container.getDatabase(),
    user: container.getUsername(),
    password: container.getUserPassword(),
  };

  const sequelize = new Sequelize(buildSequelizeOptions(toDatabaseConfig(database)));
  try {
    await createMigrator(sequelize).up();
  } finally {
    await sequelize.close();
  }

  project.provide('database', database);
  // A fresh key pair per run: the tests play the identity provider.
  project.provide('jwtKeys', generateRsaKeyPair());

  return async () => {
    await container.stop();
  };
}
