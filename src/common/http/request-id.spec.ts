import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { REQUEST_ID_HEADER, requestIdMiddleware, resolveRequestId } from './request-id.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('resolveRequestId', () => {
  it('keeps a well-formed incoming id', () => {
    expect(resolveRequestId('gateway-123:abc.def')).toBe('gateway-123:abc.def');
  });

  it('takes the first value of a repeated header', () => {
    expect(resolveRequestId(['first', 'second'])).toBe('first');
  });

  it.each([undefined, '', 'has space', 'line\nbreak', 'x'.repeat(129), '<script>'])(
    'replaces unsafe value %j with a UUID',
    (incoming) => {
      expect(resolveRequestId(incoming)).toMatch(UUID);
    },
  );
});

describe('requestIdMiddleware', () => {
  it('sets req.id and the response header, then calls next', () => {
    const request = { headers: { [REQUEST_ID_HEADER]: 'abc-1' } } as unknown as Request;
    const setHeader = vi.fn();
    const next: NextFunction = vi.fn();

    requestIdMiddleware(request, { setHeader } as unknown as Response, next);

    expect(Reflect.get(request, 'id')).toBe('abc-1');
    expect(setHeader).toHaveBeenCalledWith(REQUEST_ID_HEADER, 'abc-1');
    expect(next).toHaveBeenCalledOnce();
  });
});
