/**
 * Prints a signed RS256 access token to stdout, as a local stand-in for the identity provider.
 * For development only. In production, the real identity provider issues the tokens.
 *
 *   npm run -s dev:token                                    read and write scopes, 1 hour
 *   npm run -s dev:token -- --scope products:read           read-only token
 *   npm run -s dev:token -- --sub alice --ttl 15m
 *
 *   TOKEN=$(npm run -s dev:token)
 */
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { JwtSigner, type Duration } from '@nestjs/authentication';
import { readDevPrivateKey } from './lib/dev-keys.js';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const { values } = parseArgs({
  options: {
    scope: { type: 'string', default: 'products:read products:write' },
    sub: { type: 'string', default: 'dev-user' },
    ttl: { type: 'string', default: '1h' },
  },
});

const DURATION = /^\d+(ms|s|m|h|d|w)$/;
const isDuration = (value: string): value is Extract<Duration, string> => DURATION.test(value);
if (!isDuration(values.ttl)) {
  console.error(`--ttl must be a duration such as 15m or 1h (got "${values.ttl}")`);
  process.exit(2);
}

const signer = new JwtSigner({
  key: readDevPrivateKey(),
  issuer: process.env.AUTH_JWT_ISSUER ?? 'https://auth.local.dev',
  audience: process.env.AUTH_JWT_AUDIENCE ?? 'products-service',
  ttl: values.ttl,
});

process.stdout.write(
  `${signer.sign({ sub: values.sub, scope: values.scope, client_id: 'dev-cli' })}\n`,
);
