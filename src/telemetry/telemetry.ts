/**
 * The instrumentation entry point (src/instrumentation.ts) runs before Nest and keeps the
 * OpenTelemetry SDK here, so the application can flush it on shutdown without importing it.
 */
export const OTEL_SDK_KEY = Symbol.for('products-service.opentelemetry-sdk');

export interface ShutdownableSdk {
  shutdown(): Promise<void>;
}

export function getRegisteredSdk(): ShutdownableSdk | undefined {
  return (globalThis as Record<symbol, ShutdownableSdk | undefined>)[OTEL_SDK_KEY];
}

export function registerSdk(sdk: ShutdownableSdk): void {
  (globalThis as Record<symbol, ShutdownableSdk | undefined>)[OTEL_SDK_KEY] = sdk;
}
