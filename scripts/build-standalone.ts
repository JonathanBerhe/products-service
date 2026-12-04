/**
 * Builds `build/`, the standalone runtime folder. The Docker build stage runs this script and
 * the runtime stage copies its output:
 *
 *   build/package.json        name, version, "type": "module"
 *   build/dist/               the tsc output of the same sources that the tests cover
 *   build/node_modules/       only the dependency files that dist/ loads, plus their licenses
 *
 *   npm run build:standalone  (runs `nest build` first)
 *
 * @vercel/nft (Node File Trace, the tracer behind the Next.js standalone output) follows every
 * import and require from the entry points and lists the files they reach.
 *
 * Inside the repository, Node also finds packages in the repository's node_modules, so a local
 * build/ cannot prove that the trace is complete. Only the image can: run `npm run test:image`.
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
  'dist/database/cli/migrate.js',
  'dist/database/cli/seed.js',
];

/**
 * How a module is loaded at run time, so it resolves to the same file as in production:
 * `from` is the package that loads it ('app' for the application itself), `kind` is the loader.
 */
interface RuntimeLoad {
  specifier: string;
  from: string;
  kind: 'require' | 'import';
}

/**
 * Modules loaded in ways that no static analysis can follow:
 * - Sequelize requires its driver with a computed name.
 * - src/instrumentation.ts passes the OpenTelemetry loader hook to module.register() as a string.
 */
const TRACE_ALSO: RuntimeLoad[] = [
  { specifier: 'mysql2', from: 'sequelize', kind: 'require' },
  { specifier: '@opentelemetry/instrumentation/hook.mjs', from: 'app', kind: 'import' },
];

/** Packages whose files are read from disk, not imported (Swagger UI assets): copied whole. */
const COPY_WHOLE: RuntimeLoad[] = [
  { specifier: 'swagger-ui-dist', from: '@nestjs/swagger', kind: 'require' },
];

/**
 * nft reports these and keeps going. They are harmless: optional peers that are not installed
 * and whose code paths the service never runs. Any other warning fails the build, because nft
 * does not follow the imports of a file it cannot resolve or parse.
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

/** Top-level files and folders that carry a package's license terms. */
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

function isHarmless(message: string, moduleParseFailures: Set<string>): boolean {
  const unresolved = /^Failed to resolve dependency "([^"]+)"/.exec(message);
  if (unresolved) {
    const specifier = unresolved[1];
    return OPTIONAL_NOT_INSTALLED.some(
      (name) => specifier === name || specifier.startsWith(`${name}/`),
    );
  }
  const parse = /^Failed to parse (.+) as (script|module):/.exec(message);
  if (parse) {
    const [, file, mode] = parse;
    // Not JavaScript (nft also looks at data files such as LICENSE), or a script-mode failure of
    // an ES module that parsed fine as a module.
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
const unexpected = messages.filter((message) => !isHarmless(message, moduleParseFailures));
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
