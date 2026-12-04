import { RequestMethod, VersioningType, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { Registry } from 'prom-client';
import { requestIdMiddleware } from '../common/http/request-id.js';
import type { AppConfig } from '../config/configuration.js';
import { createHttpMetricsMiddleware } from '../metrics/http-metrics.middleware.js';
import { METRICS_REGISTRY } from '../metrics/metrics.constants.js';
import { setupSwagger } from '../openapi/swagger.js';

export const API_PREFIX = 'api';

/**
 * URL layout: /api/v1/... for the API, /health/* and /metrics at the root for operations.
 * Shared with the OpenAPI export, so the published contract has the same paths.
 */
export function configureRouting(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX, {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
      { path: 'metrics', method: RequestMethod.GET },
    ],
  });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
}

/**
 * HTTP platform setup shared by main.ts and the integration tests, so tests run the same stack.
 * Create the app with `{ bodyParser: false, bufferLogs: true }`: the JSON parser is added
 * here with an explicit size limit.
 */
export function configureApp(app: NestExpressApplication): AppConfig['app'] {
  const config = {
    app: app.get<ConfigService<AppConfig, true>>(ConfigService).get('app', { infer: true }),
  };
  app.useLogger(app.get(Logger));

  // Identify and measure every request first, including the ones a later layer rejects.
  app.use(requestIdMiddleware);
  app.use(createHttpMetricsMiddleware(app.get<Registry>(METRICS_REGISTRY)));

  app.set('trust proxy', config.app.trustProxy);
  app.use(
    helmet({
      // Swagger UI loads its own scripts and styles from this origin only.
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );

  if (config.app.corsOrigins.length > 0) {
    app.enableCors({
      origin: config.app.corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
      exposedHeaders: ['Location', 'Retry-After', 'X-Request-Id'],
      maxAge: 600,
    });
  }

  // JSON only, with a small limit: a product never needs a large body.
  app.useBodyParser('json', { limit: config.app.bodyLimit });

  configureRouting(app);
  app.enableShutdownHooks();

  if (config.app.swaggerEnabled) {
    setupSwagger(app);
  }
  return config.app;
}
