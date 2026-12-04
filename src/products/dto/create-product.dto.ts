import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDefined, IsInt, IsString, Length, Matches, Max, Min } from 'class-validator';
import { MAX_PRICE, MONEY_PATTERN, toMoneyString } from '../../common/money.js';
import { MAX_STOCK } from '../product.constants.js';

export const PRODUCT_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;
// No control characters (newlines, tabs, NUL, ...) in display names.
const PRINTABLE_TEXT = /^[^\p{Cc}]+$/u;

export class CreateProductDto {
  @ApiProperty({
    description:
      'Unique business key chosen by the client, for example a SKU. Letters, digits, "-" and "_". Case-sensitive.',
    example: 'MS-WL-002',
    minLength: 1,
    maxLength: 64,
    pattern: PRODUCT_TOKEN_PATTERN.source,
  })
  @Matches(PRODUCT_TOKEN_PATTERN, {
    message: 'productToken can contain only letters, digits, "-" and "_"',
  })
  @Length(1, 64)
  @IsString()
  @IsDefined()
  productToken: string;

  @ApiProperty({
    description: 'Display name. Leading and trailing spaces are removed.',
    example: 'Wireless Mouse',
    minLength: 1,
    maxLength: 255,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(PRINTABLE_TEXT, { message: 'name cannot contain control characters' })
  @Length(1, 255)
  @IsString()
  @IsDefined()
  name: string;

  @ApiProperty({
    description: `Unit price, at least 0 and at most ${MAX_PRICE}, with up to 2 decimal places. Send a JSON number or a decimal string. Responses always use a string, for example "24.99".`,
    oneOf: [
      { type: 'string', pattern: MONEY_PATTERN.source, example: '24.99' },
      { type: 'number', minimum: 0, example: 24.99 },
    ],
    example: '24.99',
  })
  @Transform(({ value }: { value: unknown }) => toMoneyString(value))
  @IsDefined()
  @Matches(MONEY_PATTERN, {
    message: 'price must be a decimal number >= 0 with at most 2 decimal places, for example 24.99',
  })
  price: string;

  @ApiProperty({ description: 'Units in stock.', example: 340, minimum: 0, maximum: MAX_STOCK })
  @Max(MAX_STOCK)
  @Min(0)
  @IsInt()
  @IsDefined()
  stock: number;
}
