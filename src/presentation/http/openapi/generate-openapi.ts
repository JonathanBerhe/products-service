/**
 * Writes the OpenAPI document to docs/openapi.json (`npm run openapi:generate`).
 * Nest "preview" mode reads the route metadata but creates no providers, so it needs no MySQL and
 * no real secrets. CI fails when the output differs from the committed file.
 */
import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '../../../app.module.js';
import { configureRouting } from '../configure-app.js';
import { buildOpenApiDocument } from './swagger.js';

const output = process.argv[2] ?? 'docs/openapi.json';

const app = await NestFactory.create<NestExpressApplication>(AppModule, {
  preview: true,
  logger: false,
  abortOnError: false,
});
configureRouting(app);

const document = buildOpenApiDocument(app);
writeFileSync(output, `${JSON.stringify(document, null, 2)}\n`);
console.log(`OpenAPI document written to ${output} (${Object.keys(document.paths).length} paths).`);
await app.close();
