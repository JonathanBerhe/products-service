/**
 * OpenTelemetry bootstrap. It must run before Nest and the patched libraries load:
 *
 *   node --import ./dist/instrumentation.js dist/main.js
 *
 * Standard OpenTelemetry variables:
 *   OTEL_SDK_DISABLED=true            turn tracing off (the SDK does not load)
 *   OTEL_SERVICE_NAME                 defaults to products-service
 *   OTEL_EXPORTER_OTLP_ENDPOINT       OTLP/HTTP collector, for example http://jaeger:4318
 *   OTEL_TRACES_SAMPLER(_ARG)         sampling, for example parentbased_traceidratio and 0.1
 */
import { register } from 'node:module';

if (process.env.OTEL_SDK_DISABLED !== 'true') {
  // A loader hook patches ES modules (Nest 12 and this app). It must run before they load,
  // so every import below is dynamic.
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
    { QUIET_PATHS },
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
    import('./shared/app-info.js'),
    import('./shared/http/quiet-paths.js'),
    import('./infrastructure/telemetry/telemetry.js'),
  ]);

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: process.env.OTEL_SERVICE_NAME ?? APP_INFO.name,
      [ATTR_SERVICE_VERSION]: APP_INFO.version,
    }),
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      new HttpInstrumentation({
        ignoreIncomingRequestHook: (request) => QUIET_PATHS.has(request.url ?? ''),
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
