import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Fitness test of the layered structure (ADR 0015). Each layer imports only the layers listed
 * here. Nest modules (`*.module.ts`) and the root files are wiring, so they can import any layer.
 */
const ALLOWED_IMPORTS = {
  domain: [],
  shared: ['domain'],
  config: [],
  application: ['domain', 'shared'],
  infrastructure: ['domain', 'shared', 'config'],
  presentation: ['application', 'domain', 'shared', 'config'],
} as const satisfies Record<string, readonly string[]>;

type Layer = keyof typeof ALLOWED_IMPORTS;

const ROOT_FILES = new Set([
  'main.ts',
  'instrumentation.ts',
  'healthcheck.ts',
  'app.module.ts',
  'core.module.ts',
  'architecture.unit.ts',
]);

const SRC = import.meta.dirname;
// Relative specifiers of `from '...'` clauses and of dynamic `import('...')` calls.
const RELATIVE_IMPORT =
  /\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]|\bimport\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]/g;

const isLayer = (name: string): name is Layer => Object.hasOwn(ALLOWED_IMPORTS, name);

function layerOf(path: string): Layer | undefined {
  const [top = ''] = relative(SRC, path).split(sep);
  return isLayer(top) ? top : undefined;
}

function sourceFiles(): string[] {
  return readdirSync(SRC, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .map((entry) => join(entry.parentPath, entry.name));
}

function forbiddenImports(): string[] {
  const found: string[] = [];
  for (const file of sourceFiles()) {
    const layer = layerOf(file);
    if (layer === undefined || file.endsWith('.module.ts')) continue;
    const allowed: readonly string[] = ALLOWED_IMPORTS[layer];
    for (const match of readFileSync(file, 'utf8').matchAll(RELATIVE_IMPORT)) {
      const specifier = match[1] ?? match[2] ?? '';
      const target = layerOf(join(dirname(file), specifier));
      if (target !== undefined && target !== layer && !allowed.includes(target)) {
        found.push(`${relative(SRC, file)} (${layer}) imports ${specifier} (${target})`);
      }
    }
  }
  return found;
}

describe('architecture', () => {
  it('keeps every source file in a layer folder or in the root allow-list', () => {
    const misplaced = readdirSync(SRC).filter((name) => !isLayer(name) && !ROOT_FILES.has(name));
    expect(misplaced).toEqual([]);
  });

  it('imports across layers only in the allowed direction', () => {
    expect(forbiddenImports()).toEqual([]);
  });
});
