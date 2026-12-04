import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';

/**
 * The decorated property and `otherProperty` cannot both be present.
 * Combine it with `@ValidateIf()` to express "exactly one of A or B".
 */
export function IsExclusiveWith(otherProperty: string, options?: ValidationOptions) {
  return (target: object, propertyName: string): void => {
    registerDecorator({
      name: 'isExclusiveWith',
      target: target.constructor,
      propertyName,
      constraints: [otherProperty],
      options: {
        message: (args: ValidationArguments) =>
          `${args.property} and ${String(args.constraints[0])} cannot be sent together`,
        ...options,
      },
      validator: {
        validate(value: unknown, args: ValidationArguments): boolean {
          const other: unknown = Reflect.get(args.object, String(args.constraints[0]));
          return value === undefined || other === undefined;
        },
      },
    });
  };
}
