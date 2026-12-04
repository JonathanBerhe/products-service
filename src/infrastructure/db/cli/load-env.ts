import { existsSync } from 'node:fs';

/**
 * Loads `.env` for the database commands on a developer machine. Variables that are already set
 * win, as in the Nest ConfigModule. In production or without a `.env` file, it does nothing.
 */
export function loadDotEnvForCli(path = '.env'): void {
  if (process.env.NODE_ENV !== 'production' && existsSync(path)) {
    process.loadEnvFile(path);
  }
}
