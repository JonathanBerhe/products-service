import { RequestMethod, VersioningType, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { Registry } from 'prom-client';
import { requestIdMiddleware } from '../../shared/http/request-id.js';
import type { AppConfig } from '../../config/configuration.js';
import { createHttpMetricsMiddleware } from './http-metrics.middleware.js';
import { METRICS_REGISTRY } from '../../shared/metrics/metrics.constants.js';
import { setupSwagger } from './openapi/swagger.js';

export const API_PREFIX = 'api';

const CORS_MAX_AGE_SECONDS = 600;

/**
 * Serves the API under /api/v1, and /health/* and /metrics at the root. The OpenAPI export uses
 * it too, so the published contract has the same paths.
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
 * HTTP setup shared by main.ts and the integration tests, so the tests run the same stack.
 * Create the app with `{ bodyParser: false, bufferLogs: true }`: it adds its own JSON parser.
 */
export function configureApp(app: NestExpressApplication): AppConfig['app'] {
  const appConfig = app
    .get<ConfigService<AppConfig, true>>(ConfigService)
    .get('app', { infer: true });
  app.useLogger(app.get(Logger));

  // Identify and measure every request first, also the ones that a later layer rejects.
  app.use(requestIdMiddleware);
  app.use(createHttpMetricsMiddleware(app.get<Registry>(METRICS_REGISTRY)));

  app.set('trust proxy', appConfig.trustProxy);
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

  if (appConfig.corsOrigins.length > 0) {
    app.enableCors({
      origin: appConfig.corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
      exposedHeaders: ['Location', 'Retry-After', 'X-Request-Id'],
      maxAge: CORS_MAX_AGE_SECONDS,
    });
  }

  // JSON only, with a small limit: a product never needs a large body.
  app.useBodyParser('json', { limit: appConfig.bodyLimit });

  configureRouting(app);
  app.enableShutdownHooks();

  if (appConfig.swaggerEnabled) {
    setupSwagger(app);
  }
  return appConfig;
}
