import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { FieldError } from '../errors/problem-details.js';

/** Thrown by the global ValidationPipe. Carries one entry per broken constraint. */
export class RequestValidationException extends BadRequestException {
  constructor(readonly fieldErrors: FieldError[]) {
    super('The request contains invalid fields.');
  }
}

/** Flattens nested class-validator errors to `{ field: 'a.b[0].c', message }` entries. */
export function flattenValidationErrors(errors: ValidationError[], parentPath = ''): FieldError[] {
  return errors.flatMap((error) => {
    const segment = /^\d+$/.test(error.property) ? `[${error.property}]` : error.property;
    const path = parentPath
      ? segment.startsWith('[')
        ? `${parentPath}${segment}`
        : `${parentPath}.${segment}`
      : segment;
    const own = Object.values(error.constraints ?? {}).map((message) => ({ field: path, message }));
    return [...own, ...flattenValidationErrors(error.children ?? [], path)];
  });
}

export const validationExceptionFactory = (errors: ValidationError[]): RequestValidationException =>
  new RequestValidationException(flattenValidationErrors(errors));
