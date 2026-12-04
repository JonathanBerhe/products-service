import type { ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';
import {
  flattenValidationErrors,
  validationExceptionFactory,
} from './request-validation.exception.js';

describe('flattenValidationErrors', () => {
  it('turns nested errors into dotted and indexed paths', () => {
    const errors: ValidationError[] = [
      { property: 'name', constraints: { isString: 'name must be a string' }, children: [] },
      {
        property: 'items',
        children: [
          {
            property: '0',
            children: [
              {
                property: 'quantity',
                constraints: { min: 'quantity must not be less than 1' },
                children: [],
              },
            ],
          },
        ],
      },
    ];

    expect(flattenValidationErrors(errors)).toEqual([
      { field: 'name', message: 'name must be a string' },
      { field: 'items[0].quantity', message: 'quantity must not be less than 1' },
    ]);
  });

  it('builds a RequestValidationException with a 400 status', () => {
    const exception = validationExceptionFactory([
      {
        property: 'stock',
        constraints: { isInt: 'stock must be an integer number' },
        children: [],
      },
    ]);
    expect(exception.getStatus()).toBe(400);
    expect(exception.fieldErrors).toEqual([
      { field: 'stock', message: 'stock must be an integer number' },
    ]);
  });
});
