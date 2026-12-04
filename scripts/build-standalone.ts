/**
 * Builds `build/`, the folder that the runtime stage of the Dockerfile copies:
 *
 *   build/package.json        name, version, "type": "module"
 *   build/dist/               the tsc output of the same sources that the tests cover
 *   build/node_modules/       only the dependency files that dist/ loads, plus their licenses
 *
 *   npm run build:standalone  (runs `nest build` first)
 *
 * @vercel/nft follows every import from the entry points. Only the image proves that the trace
 * is complete, because a local build/ also finds the packages of the repository. To prove it, run
 * `npm run test:e2e`.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nodeFileTrace } from '@vercel/nft';

const ROOT = process.cwd();
const OUT = 'build';
const require = createRequire(import.meta.url);

/** Every process that the image starts. */
const ENTRY_POINTS = [
  'dist/main.js',
  'dist/instrumentation.js',
  'dist/healthcheck.js',
  'dist/infrastructure/db/cli/migrate.js',
  'dist/infrastructure/db/cli/seed.js',
];

/** A module load at run time. Resolving it from `from` gives the same file as in production. */
interface RuntimeLoad {
  specifier: string;
  /** The package that loads the module, or 'app' for the application itself. */
  from: string;
  kind: 'require' | 'import';
}

/**
 * Modules that static analysis cannot follow:
 * - Sequelize requires its driver with a computed name.
 * - src/instrumentation.ts passes the OpenTelemetry loader hook to module.register() as a string.
 */
const TRACE_ALSO: RuntimeLoad[] = [
  { specifier: 'mysql2', from: 'sequelize', kind: 'require' },
  { specifier: '@opentelemetry/instrumentation/hook.mjs', from: 'app', kind: 'import' },
];

/** Packages read from disk, not imported (Swagger UI assets). The build copies them whole. */
const COPY_WHOLE: RuntimeLoad[] = [
  { specifier: 'swagger-ui-dist', from: '@nestjs/swagger', kind: 'require' },
];

/**
 * Optional peers that are not installed. The service never runs their code, so their nft warnings
 * are harmless. Any other warning fails the build, because nft does not follow the imports of a
 * file that it cannot resolve or parse.
 */
const OPTIONAL_NOT_INSTALLED = [
  '@nestjs/microservices',
  '@nestjs/websockets',
  '@fastify/static',
  '@nestjs/axios',
  '@nestjs/typeorm',
  '@nestjs/mongoose',
  '@mikro-orm/core',
  'pg-hstore',
  'class-transformer/storage',
  'cardinal',
];

/** Top-level files and folders of a package that hold its license terms. */
const LICENSE_ENTRY = /^(licen[cs]e|notice|copying)/i;

const notSourceMap = (file: string): boolean => !file.endsWith('.map');
const toPosix = (file: string): string => file.split(sep).join('/');

/** Resolves a runtime load to an absolute file, from the package that performs it. */
function resolveLoad({ specifier, from, kind }: RuntimeLoad): string {
  if (from === 'app') {
    // The application resolves from dist/, which shares the root node_modules with this script.
    return kind === 'import'
      ? fileURLToPath(import.meta.resolve(specifier))
      : require.resolve(specifier);
  }
  if (kind === 'import') {
    throw new Error(
      `Resolving an import() from a dependency (${from}) is not supported: ${specifier}`,
    );
  }
  return createRequire(require.resolve(from)).resolve(specifier);
}

/** Folder of the package that contains a file: the nearest package.json with the given name. */
function packageRootOf(file: string, name: string): string {
  for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8')).name === name)
      return dir;
  }
  throw new Error(`No package.json named "${name}" above ${file}`);
}

/** node_modules/a/x.js -> node_modules/a, node_modules/@s/b/node_modules/c/y.js -> .../node_modules/c */
function packageDirOf(posixFile: string): string {
  const parts = posixFile.split('/');
  const at = parts.lastIndexOf('node_modules');
  return parts.slice(0, at + (parts[at + 1]?.startsWith('@') ? 3 : 2)).join('/');
}

function isHarmlessWarning(message: string, moduleParseFailures: Set<string>): boolean {
  const unresolved = /^Failed to resolve dependency "([^"]+)"/.exec(message);
  if (unresolved) {
    const specifier = unresolved[1];
    return OPTIONAL_NOT_INSTALLED.some(
      (name) => specifier === name || specifier.startsWith(`${name}/`),
    );
  }
  const parseFailure = /^Failed to parse (.+) as (script|module):/.exec(message);
  if (parseFailure) {
    const [, file, mode] = parseFailure;
    // A file that is not JavaScript (nft also reads data files such as LICENSE), or an ES module
    // that failed only in script mode.
    return !/\.[cm]?js$/.test(file) || (mode === 'script' && !moduleParseFailures.has(file));
  }
  return false;
}

rmSync(OUT, { recursive: true, force: true });
cpSync('dist', join(OUT, 'dist'), { recursive: true });

const { fileList, warnings } = await nodeFileTrace(
  [...ENTRY_POINTS, ...TRACE_ALSO.map(resolveLoad)],
  {
    base: ROOT,
    ignore: ['.env', '.env.*', `${OUT}/**`],
  },
);

const messages = [...warnings].map((warning) => warning.message);
const moduleParseFailures = new Set(
  messages.flatMap((message) => /^Failed to parse (.+) as module:/.exec(message)?.[1] ?? []),
);
const unexpected = messages.filter((message) => !isHarmlessWarning(message, moduleParseFailures));
if (unexpected.length > 0) {
  console.error(
    `The trace is incomplete. Unexpected @vercel/nft warnings:\n\n${unexpected.join('\n\n')}`,
  );
  process.exit(1);
}

const dependencies = [...fileList]
  .map(toPosix)
  .filter((file) => file.startsWith('node_modules/') && notSourceMap(file));
for (const file of dependencies) {
  mkdirSync(dirname(join(OUT, file)), { recursive: true });
  cpSync(join(ROOT, file), join(OUT, file));
}

const packageDirs = new Set(dependencies.map(packageDirOf));
for (const load of COPY_WHOLE) {
  const dir = toPosix(relative(ROOT, packageRootOf(resolveLoad(load), load.specifier)));
  cpSync(dir, join(OUT, dir), { recursive: true, filter: notSourceMap });
  packageDirs.add(dir);
}

// Redistributing a package means shipping its license and notice files with it.
let licenseFiles = 0;
for (const dir of packageDirs) {
  for (const entry of readdirSync(join(ROOT, dir))) {
    if (LICENSE_ENTRY.test(entry)) {
      cpSync(join(ROOT, dir, entry), join(OUT, dir, entry), { recursive: true });
      licenseFiles++;
    }
  }
}

const pkg: unknown = JSON.parse(readFileSync('package.json', 'utf8'));
const field = (key: string): unknown =>
  typeof pkg === 'object' && pkg !== null ? Reflect.get(pkg, key) : undefined;
writeFileSync(
  join(OUT, 'package.json'),
  `${JSON.stringify({ name: field('name'), version: field('version'), private: true, type: 'module' }, null, 2)}\n`,
);

console.log(
  `Standalone build in ${OUT}/: dist/, ${dependencies.length} traced dependency files from ` +
    `${packageDirs.size} packages, ${licenseFiles} license files.`,
);
