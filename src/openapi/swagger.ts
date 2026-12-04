import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { APP_INFO } from '../common/app-info.js';

const DESCRIPTION = `
Manages the product catalog of the e-commerce platform: create, list, read, update stock and delete products.

**Authentication.** Every \`/api\` route needs an OAuth 2.0 access token (JWT, RS256) in the \`Authorization: Bearer\` header.
Reading needs the \`products:read\` scope. Writing needs \`products:write\`.
For local development, get a token with \`npm run dev:token\` and paste it in **Authorize**.

**Errors.** Every error uses [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) (\`application/problem+json\`).
Branch on the stable \`code\` member, not on the text of \`detail\`.

**Money.** Prices are exact decimal strings with 2 decimal places, for example \`"24.99"\`.

**Tracing.** Send \`X-Request-Id\` to correlate a request with the service logs. The response always returns it.
`.trim();

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Products Service API')
    .setDescription(DESCRIPTION)
    .setVersion(APP_INFO.version)
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token with the products:read and/or products:write scope.',
      },
      'bearer',
    )
    .addTag('products', 'Product catalog and stock')
    .addTag('operations', 'Health probes and metrics (no authentication)')
    .build();

  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (controllerKey: string, methodKey: string) =>
      `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
  });
}

/** Serves Swagger UI at /docs and the raw document at /docs/openapi.json and /docs/openapi.yaml. */
export function setupSwagger(app: INestApplication): void {
  SwaggerModule.setup('docs', app, () => buildOpenApiDocument(app), {
    jsonDocumentUrl: 'docs/openapi.json',
    yamlDocumentUrl: 'docs/openapi.yaml',
    customSiteTitle: 'Products Service API',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      tryItOutEnabled: true,
    },
  });
}
