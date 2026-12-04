/**
 * Schema migration command. It runs outside Nest with the migration credentials (DDL rights),
 * so the API process needs only DML rights.
 *
 *   node dist/infrastructure/db/cli/migrate.js up       apply pending migrations
 *   node dist/infrastructure/db/cli/migrate.js down     revert the last migration
 *   node dist/infrastructure/db/cli/migrate.js status   list executed and pending migrations
 */
import { Sequelize } from 'sequelize';
import { loadDatabaseConfiguration } from '../../../config/configuration.js';
import { createMigrator } from '../migrator.js';
import { buildSequelizeOptions } from '../sequelize-options.js';
import { loadDotEnvForCli } from './load-env.js';

const COMMANDS = ['up', 'down', 'status'] as const;
type Command = (typeof COMMANDS)[number];
const isCommand = (value: string): value is Command =>
  (COMMANDS as readonly string[]).includes(value);

async function main(command: Command): Promise<void> {
  loadDotEnvForCli();
  const database = loadDatabaseConfiguration(process.env);
  const sequelize = new Sequelize(
    buildSequelizeOptions(database, {
      user: database.migrationUser,
      password: database.migrationPassword,
    }),
  );
  const migrator = createMigrator(sequelize, console);

  try {
    await sequelize.authenticate();
    if (command === 'up') {
      const applied = await migrator.up();
      console.log(`Applied ${applied.length} migration(s).`);
    } else if (command === 'down') {
      const reverted = await migrator.down();
      console.log(`Reverted ${reverted.length} migration(s).`);
    } else {
      const executed = await migrator.executed();
      const pending = await migrator.pending();
      console.table([
        ...executed.map((migration) => ({ migration: migration.name, status: 'executed' })),
        ...pending.map((migration) => ({ migration: migration.name, status: 'pending' })),
      ]);
    }
  } finally {
    await sequelize.close();
  }
}

const command = process.argv[2] ?? 'up';
if (!isCommand(command)) {
  console.error(`Unknown command "${command}". Use up, down or status.`);
  process.exit(2);
}

main(command).catch((error: unknown) => {
  console.error('Migration failed:', error);
  process.exit(1);
});
