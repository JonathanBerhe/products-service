import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface PackageJson {
  name: string;
  version: string;
}

const isPackageJson = (value: unknown): value is PackageJson =>
  typeof value === 'object' &&
  value !== null &&
  typeof Reflect.get(value, 'name') === 'string' &&
  typeof Reflect.get(value, 'version') === 'string';

// src/common (dev and tests) and dist/common (build) are both two levels below the project root.
const parsed: unknown = JSON.parse(
  readFileSync(join(import.meta.dirname, '..', '..', 'package.json'), 'utf8'),
);
if (!isPackageJson(parsed)) {
  throw new Error('package.json has no name or version');
}
const packageJson = parsed;

/** Static facts about the running build, used in logs, metrics, traces and the OpenAPI document. */
export const APP_INFO = Object.freeze({
  name: packageJson.name,
  version: process.env.APP_VERSION ?? packageJson.version,
});
