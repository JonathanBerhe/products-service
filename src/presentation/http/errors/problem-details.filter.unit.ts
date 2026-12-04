import {
  ForbiddenException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  type ArgumentsHost,
} from '@nestjs/common';
import { ConnectionError, TimeoutError } from 'sequelize';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DomainError, type DomainErrorKind } from '../../../domain/errors/domain.error.js';
import { PROBLEM_CONTENT_TYPE, type ProblemDetails } from './problem-details.js';
import { ProblemDetailsFilter } from './problem-details.filter.js';

class TestDomainError extends DomainError {
  readonly code = 'TEST_CODE';
  constructor(
    readonly kind: DomainErrorKind,
    details: Record<string, unknown> = {},
  ) {
    super('Something specific happened.', details);
  }
}

function createHost(options: { headersSent?: boolean; type?: string } = {}) {
  const response = {
    headersSent: options.headersSent ?? false,
    status: vi.fn().mockReturnThis(),
    type: vi.fn().mockReturnThis(),
    send: vi.fn().mockReturnThis(),
    setHeader: vi.fn(),
  };
  const request = {
    id: 'req-1',
    originalUrl: '/api/v1/products/7?x=1',
    url: '/api/v1/products/7?x=1',
  };
  const host = {
    getType: () => options.type ?? 'http',
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as unknown as ArgumentsHost;
  const body = (): ProblemDetails => JSON.parse(response.send.mock.calls[0][0]) as ProblemDetails;
  return { host, response, body };
}

describe('ProblemDetailsFilter', () => {
  const filter = new ProblemDetailsFilter();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  // The integration tests cover the status of each kind. This test pins the full document.
  it('maps a domain error to a problem document without the query string', () => {
    const { host, response, body } = createHost();
    filter.catch(new TestDomainError('conflict', { availableStock: 3 }), host);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.type).toHaveBeenCalledWith(PROBLEM_CONTENT_TYPE);
    expect(body()).toEqual({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      detail: 'Something specific happened.',
      instance: '/api/v1/products/7',
      code: 'TEST_CODE',
      requestId: 'req-1',
      availableStock: 3,
    });
  });

  it('explains a generic 403', () => {
    const { host, body } = createHost();
    filter.catch(new ForbiddenException(), host);
    expect(body()).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      detail: 'The access token does not have the scope this operation requires.',
    });
  });

  it('keeps a specific HttpException message', () => {
    const { host, body } = createHost();
    filter.catch(new NotFoundException('Cannot GET /nope'), host);
    expect(body()).toMatchObject({ status: 404, code: 'NOT_FOUND', detail: 'Cannot GET /nope' });
  });

  it('hides the message of a 5xx HttpException', () => {
    const { host, body } = createHost();
    filter.catch(new InternalServerErrorException('db password is wrong'), host);
    expect(body()).toMatchObject({ status: 500, detail: 'An unexpected error occurred.' });
  });

  it.each([
    ['ConnectionError', new ConnectionError(new Error('ECONNREFUSED'))],
    [
      'TimeoutError',
      new TimeoutError(
        Object.assign(new Error('Lock wait timeout exceeded'), { sql: 'UPDATE products' }),
      ),
    ],
  ])('answers a Sequelize %s with 503 and Retry-After', (_name, error) => {
    const { host, response, body } = createHost();
    filter.catch(error, host);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '5');
    expect(body()).toMatchObject({ status: 503, code: 'DATABASE_UNAVAILABLE' });
  });

  it('answers an unknown error with a generic 500 and logs it', () => {
    const { host, body } = createHost();
    filter.catch(new Error('SELECT * FROM secret_table failed'), host);
    expect(body()).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' });
    expect(body().detail).not.toContain('secret_table');
    expect(Logger.prototype.error).toHaveBeenCalledOnce();
  });

  it('writes nothing when the response is already sent', () => {
    const { host, response } = createHost({ headersSent: true });
    filter.catch(new TestDomainError('conflict'), host);
    expect(response.send).not.toHaveBeenCalled();
  });

  it('rethrows outside HTTP', () => {
    const { host } = createHost({ type: 'rpc' });
    const error = new Error('rpc');
    expect(() => filter.catch(error, host)).toThrow(error);
  });
});
