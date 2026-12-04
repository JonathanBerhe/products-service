import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { FieldError } from '../errors/problem-details.js';

/** The global ValidationPipe throws it, with one entry per broken constraint. */
export class RequestValidationException extends BadRequestException {
  constructor(readonly fieldErrors: FieldError[]) {
    super('The request contains invalid fields.');
  }
}

/** Appends a property to a field path: an array index as `[0]`, a name as `.name`. */
function joinPath(parentPath: string, property: string): string {
  const segment = /^\d+$/.test(property) ? `[${property}]` : property;
  if (!parentPath || segment.startsWith('[')) return `${parentPath}${segment}`;
  return `${parentPath}.${segment}`;
}

/** Flattens nested class-validator errors to `{ field: 'a.b[0].c', message }` entries. */
export function flattenValidationErrors(errors: ValidationError[], parentPath = ''): FieldError[] {
  return errors.flatMap((error) => {
    const path = joinPath(parentPath, error.property);
    const own = Object.values(error.constraints ?? {}).map((message) => ({ field: path, message }));
    return [...own, ...flattenValidationErrors(error.children ?? [], path)];
  });
}

export const validationExceptionFactory = (errors: ValidationError[]): RequestValidationException =>
  new RequestValidationException(flattenValidationErrors(errors));
