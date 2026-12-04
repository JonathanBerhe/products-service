import { ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from './request-validation.exception.js';

/**
 * The single ValidationPipe of the application.
 * - `whitelist` + `forbidNonWhitelisted`: unknown fields are an error, never silently stored.
 * - `transform`: handlers receive DTO class instances with converted types.
 * - No implicit conversion: each DTO says how to convert its fields, so "false" never becomes true.
 */
export const createValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false, exposeDefaultValues: true },
    validationError: { target: false, value: false },
    // One message per field. Decorators register bottom-up, so the rule closest to the property
    // runs first: every DTO puts its basic type check there, and range or format rules above it.
    stopAtFirstError: true,
    exceptionFactory: validationExceptionFactory,
  });
