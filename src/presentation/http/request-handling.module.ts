import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ProblemDetailsFilter } from './errors/problem-details.filter.js';
import { createValidationPipe } from './validation/validation.pipe.js';

/**
 * Registers the global pipe and filter through DI, not in main.ts, so tests that import AppModule
 * get exactly the production behavior.
 */
@Module({
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class RequestHandlingModule {}
