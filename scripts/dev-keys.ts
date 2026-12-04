/**
 * Creates (or with --force, replaces) the local development RS256 key pair in .dev/keys.
 *
 *   npm run dev:keys
 *   npm run dev:keys -- --force
 */
import { DEV_KEY_DIR, ensureDevKeyPair } from './lib/dev-keys.js';

const force = process.argv.includes('--force');
if (ensureDevKeyPair(force)) {
  console.log(`Created a development RS256 key pair in ${DEV_KEY_DIR}.`);
  if (force) console.log('Tokens signed with the old key are no longer accepted. Restart the API.');
} else {
  console.log(`Key pair exists in ${DEV_KEY_DIR}. Use --force to replace it.`);
}
