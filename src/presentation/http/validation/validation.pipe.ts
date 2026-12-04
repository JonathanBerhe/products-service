import { ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from './request-validation.exception.js';

/**
 * The only ValidationPipe of the app. An unknown field causes an error. Implicit conversion is
 * off: each DTO converts its own fields, so the string "false" never becomes `true`.
 */
export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false, exposeDefaultValues: true },
    validationError: { target: false, value: false },
    // One message per field. Decorators run bottom-up, so every DTO puts its basic type validator
    // closest to the property, and range or format rules above it.
    stopAtFirstError: true,
    exceptionFactory: validationExceptionFactory,
  });
