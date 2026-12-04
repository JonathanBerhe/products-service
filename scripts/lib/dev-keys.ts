import { generateKeyPairSync } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const DEV_KEY_DIR = join(process.cwd(), '.dev', 'keys');
export const DEV_PRIVATE_KEY = join(DEV_KEY_DIR, 'jwt-private.pem');
export const DEV_PUBLIC_KEY = join(DEV_KEY_DIR, 'jwt-public.pem');

export interface PemKeyPair {
  privateKey: string;
  publicKey: string;
}

/** RSA 2048 key pair in PEM (PKCS#8 private, SPKI public), for RS256 tokens. */
export function generateRsaKeyPair(): PemKeyPair {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

/**
 * Creates the local development key pair if it is missing, or always with `force`.
 * Returns true when it created one.
 */
export function ensureDevKeyPair(force = false): boolean {
  if (!force && existsSync(DEV_PRIVATE_KEY) && existsSync(DEV_PUBLIC_KEY)) {
    return false;
  }
  const { privateKey, publicKey } = generateRsaKeyPair();
  mkdirSync(dirname(DEV_PRIVATE_KEY), { recursive: true });
  writeFileSync(DEV_PRIVATE_KEY, privateKey, { mode: 0o600 });
  // The public key is mounted into the API container, which runs as a non-root user.
  writeFileSync(DEV_PUBLIC_KEY, publicKey, { mode: 0o644 });
  // writeFileSync applies `mode` only to a new file, so a replaced private key needs chmod.
  chmodSync(DEV_PRIVATE_KEY, 0o600);
  return true;
}

export function readDevPrivateKey(): string {
  if (!existsSync(DEV_PRIVATE_KEY)) {
    throw new Error(`No development key at ${DEV_PRIVATE_KEY}. Run "npm run setup" first.`);
  }
  return readFileSync(DEV_PRIVATE_KEY, 'utf8');
}
