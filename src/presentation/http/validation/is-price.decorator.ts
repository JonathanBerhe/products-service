import { registerDecorator, type ValidationOptions } from 'class-validator';
import { parseCents } from '../money.js';

/** The value is a price: a number from 0 to 9999999999.99 with at most 2 decimals. */
export function IsPrice(options?: ValidationOptions) {
  return (target: object, propertyName: string): void => {
    registerDecorator({
      name: 'isPrice',
      target: target.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown): boolean => parseCents(value) !== undefined,
      },
    });
  };
}
