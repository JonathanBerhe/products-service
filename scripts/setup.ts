/**
 * Local setup: creates .env from .env.example and the development JWT key pair. You can run it
 * again: it keeps existing files. With --new-keys, it replaces the key pair.
 *
 *   npm run setup
 *   npm run setup -- --new-keys
 */
import { copyFileSync, existsSync } from 'node:fs';
import { DEV_KEY_DIR, ensureDevKeyPair } from './lib/dev-keys.js';

const newKeys = process.argv.includes('--new-keys');

if (existsSync('.env')) {
  console.log('.env exists, kept as is.');
} else {
  copyFileSync('.env.example', '.env');
  console.log('Created .env from .env.example.');
}

if (ensureDevKeyPair(newKeys)) {
  console.log(`Created a development RS256 key pair in ${DEV_KEY_DIR}.`);
  if (newKeys)
    console.log('Tokens signed with the old key are no longer accepted. Restart the API.');
} else {
  console.log(
    `Development key pair exists in ${DEV_KEY_DIR}, kept as is. Use --new-keys to replace it.`,
  );
}

console.log(`
Next steps:
  npm run stack:up        start MySQL, run migrations, start the API on http://localhost:3000
  npm run dev:token       print an access token with products:read and products:write
  open http://localhost:3000/docs
`);
