/**
 * Global slot for the OpenTelemetry SDK. src/instrumentation.ts runs before Nest and stores the
 * SDK here, so the app can flush it on shutdown without importing it.
 */
export const OTEL_SDK_KEY = Symbol.for('products-service.opentelemetry-sdk');

export interface ShutdownableSdk {
  shutdown(): Promise<void>;
}

const sdkSlots = globalThis as Record<symbol, ShutdownableSdk | undefined>;

export function getRegisteredSdk(): ShutdownableSdk | undefined {
  return sdkSlots[OTEL_SDK_KEY];
}

export function registerSdk(sdk: ShutdownableSdk): void {
  sdkSlots[OTEL_SDK_KEY] = sdk;
}
