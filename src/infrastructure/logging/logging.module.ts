import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { stdTimeFunctions, type Level } from 'pino';
import { APP_INFO } from '../../shared/app-info.js';
import { QUIET_PATHS } from '../../shared/http/quiet-paths.js';
import { REQUEST_ID_HEADER, resolveRequestId } from '../../shared/http/request-id.js';
import type { AppConfigService } from '../../config/config.module.js';

/** requestIdMiddleware sets the id first. The fallback is for apps without that middleware. */
function requestIdOf(request: IncomingMessage, response: ServerResponse): string {
  const existing: unknown = Reflect.get(request, 'id');
  if (typeof existing === 'string') return existing;
  const id = resolveRequestId(request.headers[REQUEST_ID_HEADER]);
  response.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

function logLevelOf(_request: IncomingMessage, response: ServerResponse, error?: Error): Level {
  if (error || response.statusCode >= 500) return 'error';
  if (response.statusCode >= 400) return 'warn';
  return 'info';
}

/**
 * Structured pino logs with the service name, version and request id. If tracing is on, the pino
 * instrumentation adds `trace_id` and `span_id`, so Grafana links logs to traces.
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
            genReqId: requestIdOf,
            customLogLevel: logLevelOf,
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
