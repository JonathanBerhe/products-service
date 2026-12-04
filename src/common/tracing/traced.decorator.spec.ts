import { context, SpanStatusCode, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from '@opentelemetry/sdk-trace';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DomainError } from '../errors/domain.error.js';
import { currentTraceId, Traced } from './traced.decorator.js';

class ExpectedError extends DomainError {
  readonly code = 'EXPECTED';
  readonly kind = 'not_found';
  constructor() {
    super('expected');
  }
}

class Worker {
  @Traced()
  async succeed(value: number): Promise<number> {
    return value * 2;
  }

  @Traced('custom.span')
  async withTraceId(): Promise<string | undefined> {
    return currentTraceId();
  }

  @Traced()
  async failExpected(): Promise<void> {
    throw new ExpectedError();
  }

  @Traced()
  async failUnexpected(): Promise<void> {
    throw new Error('boom');
  }
}

describe('@Traced()', () => {
  const exporter = new InMemorySpanExporter();
  // OpenTelemetry JS 3: processors take an options object, and export is asynchronous.
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] });
  const worker = new Worker();
  const finishedSpans = async () => {
    await provider.forceFlush();
    return exporter.getFinishedSpans();
  };

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    trace.setGlobalTracerProvider(provider);
  });

  afterAll(() => {
    trace.disable();
    context.disable();
  });

  beforeEach(() => exporter.reset());

  it('wraps the method in a span named Class.method and keeps the result', async () => {
    await expect(worker.succeed(21)).resolves.toBe(42);
    const [span] = await finishedSpans();
    expect(span?.name).toBe('Worker.succeed');
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
  });

  it('accepts a custom name and exposes the active trace id', async () => {
    const traceId = await worker.withTraceId();
    const [span] = await finishedSpans();
    expect(span?.name).toBe('custom.span');
    expect(traceId).toBe(span?.spanContext().traceId);
  });

  it('keeps the span status OK for expected domain errors', async () => {
    await expect(worker.failExpected()).rejects.toBeInstanceOf(ExpectedError);
    const [span] = await finishedSpans();
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
    expect(span?.attributes['app.error.code']).toBe('EXPECTED');
  });

  it('marks the span as failed for unexpected errors', async () => {
    await expect(worker.failUnexpected()).rejects.toThrow('boom');
    const [span] = await finishedSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(span?.events.map((event) => event.name)).toContain('exception');
  });

  it('returns no trace id outside a span', () => {
    expect(currentTraceId()).toBeUndefined();
  });

  it('refuses to decorate something that is not a method', () => {
    const descriptor: PropertyDescriptor = { value: 42 };
    expect(() => Traced()({}, 'notAMethod', descriptor)).toThrow(TypeError);
  });
});
