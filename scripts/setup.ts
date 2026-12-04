/**
 * One-time local setup: creates .env from .env.example and the development JWT key pair.
 * You can run it again: it never overwrites existing files.
 *
 *   npm run setup
 */
import { copyFileSync, existsSync } from 'node:fs';
import { DEV_KEY_DIR, ensureDevKeyPair } from './lib/dev-keys.js';

if (existsSync('.env')) {
  console.log('.env exists, kept as is.');
} else {
  copyFileSync('.env.example', '.env');
  console.log('Created .env from .env.example.');
}

if (ensureDevKeyPair()) {
  console.log(`Created a development RS256 key pair in ${DEV_KEY_DIR}.`);
} else {
  console.log(`Development key pair exists in ${DEV_KEY_DIR}, kept as is.`);
}

console.log(`
Next steps:
  npm run stack:up        start MySQL, run migrations, start the API on http://localhost:3000
  npm run dev:token       print an access token with products:read and products:write
  open http://localhost:3000/docs
`);
