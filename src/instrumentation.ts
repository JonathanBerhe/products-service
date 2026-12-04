/**
 * OpenTelemetry bootstrap. It must run before Nest and the libraries it patches are loaded:
 *
 *   node --import ./dist/instrumentation.js dist/main.js
 *
 * Configuration uses the standard OpenTelemetry variables:
 *   OTEL_SDK_DISABLED=true            turn tracing off (nothing below is loaded)
 *   OTEL_SERVICE_NAME                 defaults to products-service
 *   OTEL_EXPORTER_OTLP_ENDPOINT       OTLP/HTTP collector, for example http://jaeger:4318
 *   OTEL_TRACES_SAMPLER(_ARG)         sampling, for example parentbased_traceidratio and 0.1
 */
import { register } from 'node:module';

if (process.env.OTEL_SDK_DISABLED !== 'true') {
  // ES modules (Nest 12 and this app) are patched through a loader hook, which has to be
  // registered before they are imported. Everything below is imported dynamically for that reason.
  register('@opentelemetry/instrumentation/hook.mjs', import.meta.url);

  const [
    { NodeSDK },
    { OTLPTraceExporter },
    { HttpInstrumentation },
    { ExpressInstrumentation },
    { MySQL2Instrumentation },
    { PinoInstrumentation },
    { resourceFromAttributes },
    { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION },
    { APP_INFO },
    { registerSdk },
  ] = await Promise.all([
    import('@opentelemetry/sdk-node'),
    import('@opentelemetry/exporter-trace-otlp-http'),
    import('@opentelemetry/instrumentation-http'),
    import('@opentelemetry/instrumentation-express'),
    import('@opentelemetry/instrumentation-mysql2'),
    import('@opentelemetry/instrumentation-pino'),
    import('@opentelemetry/resources'),
    import('@opentelemetry/semantic-conventions'),
    import('./common/app-info.js'),
    import('./telemetry/telemetry.js'),
  ]);

  const quietPaths = new Set(['/health/live', '/health/ready', '/metrics']);

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME ?? APP_INFO.name,
      [ATTR_SERVICE_VERSION]: APP_INFO.version,
    }),
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      new HttpInstrumentation({
        // Probes and scrapes would drown the real traffic in the trace backend.
        ignoreIncomingRequestHook: (request) => quietPaths.has(request.url ?? ''),
      }),
      new ExpressInstrumentation(),
      // Statement text without parameter values: no customer data in traces.
      new MySQL2Instrumentation(),
      new PinoInstrumentation(),
    ],
  });

  sdk.start();
  registerSdk(sdk);
}
