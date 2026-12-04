import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  type ArgumentsHost,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ConnectionError, TimeoutError } from 'sequelize';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestValidationException } from '../validation/request-validation.exception.js';
import { DomainError, type DomainErrorKind } from './domain.error.js';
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

  it.each<[DomainErrorKind, number, string]>([
    ['not_found', 404, 'Not Found'],
    ['conflict', 409, 'Conflict'],
    ['rule_violation', 422, 'Unprocessable Entity'],
  ])('maps a %s domain error to %i', (kind, status, title) => {
    const { host, response, body } = createHost();
    filter.catch(new TestDomainError(kind, { availableStock: 3 }), host);

    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.type).toHaveBeenCalledWith(PROBLEM_CONTENT_TYPE);
    expect(body()).toEqual({
      type: 'about:blank',
      title,
      status,
      detail: 'Something specific happened.',
      instance: '/api/v1/products/7',
      code: 'TEST_CODE',
      requestId: 'req-1',
      availableStock: 3,
    });
  });

  it('lists field errors for a validation failure', () => {
    const { host, body } = createHost();
    filter.catch(new RequestValidationException([{ field: 'price', message: 'bad price' }]), host);
    expect(body()).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'price', message: 'bad price' }],
    });
  });

  it('maps the throttler exception to 429', () => {
    const { host, body } = createHost();
    filter.catch(new ThrottlerException(), host);
    expect(body()).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('uses the errorCode that the authentication guard sets', () => {
    const { host, body } = createHost();
    const exception = new HttpException('Unauthorized', 401);
    exception.errorCode = 'missing_credentials';
    filter.catch(exception, host);
    expect(body()).toMatchObject({
      status: 401,
      code: 'MISSING_CREDENTIALS',
      detail: 'Send an access token in the Authorization header: "Bearer <token>".',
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

  it('reports malformed JSON with its own code', () => {
    const { host, body } = createHost();
    filter.catch(
      new BadRequestException('Unexpected end of JSON input', { cause: new SyntaxError('x') }),
      host,
    );
    expect(body()).toMatchObject({ status: 400, code: 'MALFORMED_JSON' });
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
