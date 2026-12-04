import { Module } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { ProblemDetailsFilter } from './errors/problem-details.filter.js';
import { createValidationPipe } from './validation/validation.pipe.js';

/**
 * Cross-cutting request handling, registered through DI (APP_PIPE, APP_FILTER) rather than in
 * main.ts, so tests that import AppModule get exactly the production behavior.
 */
@Module({
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class CommonModule {}
