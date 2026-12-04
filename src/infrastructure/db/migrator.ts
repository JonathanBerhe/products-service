import type { QueryInterface, Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug, type LogFn } from 'umzug';
import { migrations } from './migrations/index.js';

export type { Migration } from './migration.types.js';

export interface MigratorLogger {
  info: LogFn;
  warn: LogFn;
  error: LogFn;
  debug: LogFn;
}

/**
 * Runs the migrations with Umzug. It records them in `SequelizeMeta`, the table of the Sequelize
 * CLI, so either tool can take over later.
 */
export function createMigrator(sequelize: Sequelize, logger?: MigratorLogger) {
  return new Umzug<QueryInterface>({
    migrations: migrations.map((migration) => ({
      name: migration.name,
      up: (params) => migration.up(params),
      down: (params) => migration.down(params),
    })),
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize, tableName: 'SequelizeMeta' }),
    logger,
  });
}
