import { existsSync } from 'node:fs';

/**
 * Loads `.env` for the database commands when they run on a developer machine.
 * Variables that are already set win, as with the Nest ConfigModule. Containers set real
 * environment variables and have no `.env` file, so nothing happens there.
 */
export function loadDotEnvForCli(path = '.env'): void {
  if (process.env.NODE_ENV !== 'production' && existsSync(path)) {
    process.loadEnvFile(path);
  }
}
