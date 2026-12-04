/**
 * Writes the OpenAPI document to a file without a database or real secrets:
 *
 *   npm run openapi:generate        writes docs/openapi.json
 *
 * Nest "preview" mode builds the module graph and reads the route metadata, but does not
 * instantiate providers, so nothing connects to MySQL. CI regenerates the file and fails when it
 * differs from the committed one, so the published contract never drifts from the code.
 */
import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '../app.module.js';
import { configureRouting } from '../bootstrap/configure-app.js';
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
