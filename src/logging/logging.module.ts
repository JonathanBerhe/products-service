import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { stdTimeFunctions } from 'pino';
import { APP_INFO } from '../common/app-info.js';
import { REQUEST_ID_HEADER, resolveRequestId } from '../common/http/request-id.js';
import type { AppConfigService } from '../config/config.module.js';

/** Probe and scrape traffic is frequent and uninteresting: keep it out of the access log. */
const QUIET_PATHS = new Set(['/health/live', '/health/ready', '/metrics']);

/**
 * Structured JSON logs with pino. Every line carries the service name, version and, inside a
 * request, the request id. With tracing on, the OpenTelemetry pino instrumentation adds
 * `trace_id` and `span_id`, so logs and traces join up in Grafana.
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => {
        const { level, format } = config.get('log', { infer: true });
        const { env } = config.get('app', { infer: true });
        return {
          pinoHttp: {
            level,
            ...(format === 'pretty'
              ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
              : {}),
            base: { service: APP_INFO.name, version: APP_INFO.version, env },
            timestamp: stdTimeFunctions.isoTime,
            formatters: { level: (label: string) => ({ level: label }) },
            // requestIdMiddleware has already set the id. The fallback covers apps without it.
            genReqId: (request: IncomingMessage, response: ServerResponse) => {
              const existing: unknown = Reflect.get(request, 'id');
              if (typeof existing === 'string') return existing;
              const id = resolveRequestId(request.headers[REQUEST_ID_HEADER]);
              response.setHeader(REQUEST_ID_HEADER, id);
              return id;
            },
            customLogLevel: (
              _request: IncomingMessage,
              response: ServerResponse,
              error?: Error,
            ) => {
              if (error || response.statusCode >= 500) return 'error';
              if (response.statusCode >= 400) return 'warn';
              return 'info';
            },
            autoLogging: {
              ignore: (request: IncomingMessage) => QUIET_PATHS.has(request.url ?? ''),
            },
            // Credentials never reach the logs.
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'res.headers["set-cookie"]',
              ],
              censor: '[REDACTED]',
            },
            serializers: {
              req: (request: {
                id: unknown;
                method: string;
                url: string;
                remoteAddress?: string;
              }) => ({
                id: request.id,
                method: request.method,
                url: request.url,
                remoteAddress: request.remoteAddress,
              }),
              res: (response: { statusCode: number }) => ({ statusCode: response.statusCode }),
            },
          },
        };
      },
    }),
  ],
})
export class LoggingModule {}
