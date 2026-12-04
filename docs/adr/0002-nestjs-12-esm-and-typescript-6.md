# 0002. NestJS 12 with ES modules and TypeScript 6

Date: 2026-12-04. Status: Accepted.

## Context

NestJS 12 is the current major version. Its packages are ES modules only, and its scaffold uses Vitest and oxlint. TypeScript 7 (the native compiler) is the latest TypeScript, but it has no stable JavaScript compiler API yet. ts-jest, typescript-eslint and the Nest CLI all need TypeScript 6 or older.

## Decision

- The project is an ES module package (`"type": "module"`, `module: nodenext`). Relative imports end in `.js`.
- TypeScript is pinned to `~6.0`. We move to TypeScript 7 when the Nest CLI supports it.
- Tests run on Vitest 5 (Vite 8 emits the decorator metadata that Nest dependency injection needs). Lint runs on oxlint with type-aware rules.
- Node.js 24 LTS, in development, in CI and in the image.

## Consequences

- The stack matches what `nest new` generates today, so Nest documentation and examples apply directly.
- `tsx` emits no decorator metadata, so it only runs scripts without dependency injection (keys, tokens, migrations). The application always runs from the compiled `dist`.
- The scaffold's hosted observability SDK (NestJS Observe) is not used. We keep a vendor-neutral stack, see [ADR 0011](0011-observability-stack.md).
