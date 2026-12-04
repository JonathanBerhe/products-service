import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { FieldError } from '../errors/problem-details.js';

/** The global ValidationPipe throws it, with one entry per broken constraint. */
export class RequestValidationException extends BadRequestException {
  constructor(readonly fieldErrors: FieldError[]) {
    super('The request contains invalid fields.');
  }
}

// The DTOs have no nested objects, so every error is a top-level field.
export const validationExceptionFactory = (errors: ValidationError[]): RequestValidationException =>
  new RequestValidationException(
    errors.flatMap((error) =>
      Object.values(error.constraints ?? {}).map((message) => ({ field: error.property, message })),
    ),
  );
