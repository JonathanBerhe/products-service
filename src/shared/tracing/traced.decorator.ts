import { SpanStatusCode, trace, type Span } from '@opentelemetry/api';
import { APP_INFO } from '../app-info.js';
import { DomainError } from '../../domain/errors/domain.error.js';

const tracer = () => trace.getTracer(APP_INFO.name, APP_INFO.version);

function recordError(span: Span, error: unknown): void {
  if (error instanceof DomainError) {
    // An expected business outcome (404, 409) is not a server fault: keep the span status OK.
    span.setAttribute('app.error.code', error.code);
    return;
  }
  span.recordException(error instanceof Error ? error : new Error(String(error)));
  span.setStatus({ code: SpanStatusCode.ERROR });
}

/**
 * Wraps an async method in a span named `Class.method`. It replaces the OpenTelemetry Nest
 * instrumentation, which does not support NestJS 12 yet. With the SDK off, the tracer is a no-op.
 */
export function Traced(spanName?: string): MethodDecorator {
  return (target, propertyKey, descriptor: PropertyDescriptor) => {
    const original: unknown = descriptor.value;
    if (typeof original !== 'function') {
      throw new TypeError(`@Traced() can only decorate methods (${String(propertyKey)})`);
    }
    const name = spanName ?? `${target.constructor.name}.${String(propertyKey)}`;

    const wrapped = function (this: unknown, ...args: unknown[]): Promise<unknown> {
      return tracer().startActiveSpan(name, async (span) => {
        try {
          return (await Reflect.apply(original, this, args)) as unknown;
        } catch (error) {
          recordError(span, error);
          throw error;
        } finally {
          span.end();
        }
      });
    };

    // Copy the metadata of other decorators (for example Nest route metadata) to the wrapper.
    for (const key of Reflect.getMetadataKeys(original)) {
      Reflect.defineMetadata(key, Reflect.getMetadata(key, original), wrapped);
    }
    Object.defineProperty(wrapped, 'name', { value: original.name });
    descriptor.value = wrapped;
    return descriptor;
  };
}

/** Trace id of the active span, when tracing records it. */
export function currentTraceId(): string | undefined {
  const context = trace.getActiveSpan()?.spanContext();
  return context && trace.isSpanContextValid(context) ? context.traceId : undefined;
}
