import { STATUS_CODES } from 'node:http';
import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ConnectionError, TimeoutError } from 'sequelize';
import { currentTraceId } from '../../../shared/tracing/traced.decorator.js';
import { RequestValidationException } from '../validation/request-validation.exception.js';
import { DomainError, type DomainErrorKind } from '../../../domain/errors/domain.error.js';
import { PROBLEM_CONTENT_TYPE, type ProblemDetails } from './problem-details.js';

const STATUS_BY_KIND: Record<DomainErrorKind, HttpStatus> = {
  not_found: HttpStatus.NOT_FOUND,
  conflict: HttpStatus.CONFLICT,
  rule_violation: HttpStatus.UNPROCESSABLE_ENTITY,
};

const CODE_BY_STATUS: Partial<Record<number, string>> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  406: 'NOT_ACCEPTABLE',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

const RETRY_AFTER_SECONDS = 5;

/** Clearer texts for the generic messages of the auth guards. */
const DETAIL_BY_CODE: Partial<Record<string, string>> = {
  MISSING_CREDENTIALS: 'Send an access token in the Authorization header: "Bearer <token>".',
  FORBIDDEN: 'The access token does not have the scope this operation requires.',
};

type ProblemCore = Pick<ProblemDetails, 'status' | 'detail' | 'code'> &
  Partial<Pick<ProblemDetails, 'errors'>> & { extensions?: Record<string, unknown> };

function messageOf(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown }).message;
  if (Array.isArray(message)) return message.join('; ');
  return typeof message === 'string' ? message : exception.message;
}

/** Hides 5xx messages. Swaps a generic status phrase for a clearer text when there is one. */
function detailOf(exception: HttpException, status: number, code: string): string {
  if (status >= 500) return 'An unexpected error occurred.';
  const message = messageOf(exception);
  const clearer = message === STATUS_CODES[status] ? DETAIL_BY_CODE[code] : undefined;
  return clearer ?? message;
}

/**
 * Turns every error into an RFC 9457 `application/problem+json` response with a stable `code`.
 * Expected errors keep their message. For an unexpected error, it logs the stack and sends a
 * generic message, so internals (SQL, file paths, stack traces) never reach the client.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception;
    }
    const http = host.switchToHttp();
    const request = http.getRequest<Request & { id?: string }>();
    const response = http.getResponse<Response>();

    const core = this.classify(exception, response);
    if (core.status >= 500) {
      this.logger.error(
        { err: exception, code: core.code, path: request.originalUrl },
        'Request failed with an unexpected error',
      );
    }
    if (response.headersSent) {
      return;
    }

    const traceId = currentTraceId();
    const problem: ProblemDetails = {
      type: 'about:blank',
      title: STATUS_CODES[core.status] ?? 'Error',
      status: core.status,
      detail: core.detail,
      instance: request.originalUrl?.split('?')[0] ?? request.url,
      code: core.code,
      ...(request.id ? { requestId: request.id } : {}),
      ...(traceId ? { traceId } : {}),
      ...(core.errors ? { errors: core.errors } : {}),
      ...core.extensions,
    };

    response.status(core.status).type(PROBLEM_CONTENT_TYPE).send(JSON.stringify(problem));
  }

  private classify(exception: unknown, response: Response): ProblemCore {
    if (exception instanceof DomainError) {
      return {
        status: STATUS_BY_KIND[exception.kind],
        code: exception.code,
        detail: exception.message,
        extensions: { ...exception.details },
      };
    }

    if (exception instanceof RequestValidationException) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: 'VALIDATION_FAILED',
        detail: exception.message,
        errors: exception.fieldErrors,
      };
    }

    if (exception instanceof ThrottlerException) {
      return {
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMITED',
        detail: 'Too many requests. Wait for the number of seconds in the Retry-After header.',
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      // Express body-parser: Nest wraps its SyntaxError in a BadRequestException.
      if (status === 400 && exception.cause instanceof SyntaxError) {
        return { status, code: 'MALFORMED_JSON', detail: 'The request body is not valid JSON.' };
      }
      const code = exception.errorCode?.toUpperCase() ?? CODE_BY_STATUS[status] ?? `HTTP_${status}`;
      return { status, code, detail: detailOf(exception, status, code) };
    }

    if (exception instanceof ConnectionError || exception instanceof TimeoutError) {
      response.setHeader('Retry-After', String(RETRY_AFTER_SECONDS));
      return {
        status: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'DATABASE_UNAVAILABLE',
        detail: 'The database is temporarily unavailable. Retry later.',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      detail: 'An unexpected error occurred. Quote the requestId when you report it.',
    };
  }
}
