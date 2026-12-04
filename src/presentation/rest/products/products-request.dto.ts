import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  NotEquals,
  ValidateIf,
} from 'class-validator';
import { MAX_PRICE, MONEY_PATTERN, toMoneyString } from '../../../domain/models/money.js';
import { SORT_ORDERS, type SortOrder } from '../../../domain/models/page.model.js';
import {
  MAX_STOCK,
  PRODUCT_SORT_FIELDS,
  type ProductSortField,
} from '../../../domain/models/product.model.js';
import { IsExclusiveWith } from '../../http/validation/is-exclusive-with.decorator.js';

export const PRODUCT_TOKEN_PATTERN = /^[A-Za-z0-9_-]+$/;
const PRODUCT_TOKEN_MESSAGE = 'productToken can contain only letters, digits, "-" and "_"';
// Display names cannot contain control characters such as newline, tab or NUL.
const PRINTABLE_TEXT = /^[^\p{Cc}]+$/u;

// Column sizes of the products table.
const PRODUCT_TOKEN_MAX_LENGTH = 64;
const NAME_MAX_LENGTH = 255;

export class CreateProductDto {
  @ApiProperty({
    description:
      'Unique business key chosen by the client, for example a SKU. Letters, digits, "-" and "_". Case-sensitive.',
    example: 'MS-WL-002',
    minLength: 1,
    maxLength: PRODUCT_TOKEN_MAX_LENGTH,
    pattern: PRODUCT_TOKEN_PATTERN.source,
  })
  @Matches(PRODUCT_TOKEN_PATTERN, { message: PRODUCT_TOKEN_MESSAGE })
  @Length(1, PRODUCT_TOKEN_MAX_LENGTH)
  @IsString()
  @IsDefined()
  productToken: string;

  @ApiProperty({
    description: 'Display name. Leading and trailing spaces are removed.',
    example: 'Wireless Mouse',
    minLength: 1,
    maxLength: NAME_MAX_LENGTH,
  })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(PRINTABLE_TEXT, { message: 'name cannot contain control characters' })
  @Length(1, NAME_MAX_LENGTH)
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

export const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const DEFAULT_SORT_FIELD: ProductSortField = 'createdAt';
const DEFAULT_SORT_ORDER: SortOrder = 'desc';
/** A deep OFFSET page scans and discards every skipped row, so the page number has a limit. */
export const MAX_PAGE = 10_000;

export class ListProductsQueryDto {
  @ApiPropertyOptional({
    description: 'Page number, starting at 1.',
    default: 1,
    minimum: 1,
    maximum: MAX_PAGE,
  })
  @IsOptional()
  @Type(() => Number)
  @Max(MAX_PAGE)
  @Min(1)
  @IsInt()
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Items per page.',
    default: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @Max(MAX_PAGE_SIZE)
  @Min(1)
  @IsInt()
  limit: number = DEFAULT_PAGE_SIZE;

  @ApiPropertyOptional({ enum: PRODUCT_SORT_FIELDS, default: DEFAULT_SORT_FIELD })
  @IsOptional()
  @IsIn(PRODUCT_SORT_FIELDS)
  sortBy: ProductSortField = DEFAULT_SORT_FIELD;

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: DEFAULT_SORT_ORDER })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: SortOrder = DEFAULT_SORT_ORDER;

  @ApiPropertyOptional({
    description: 'Return only the product with this exact productToken.',
    example: 'MS-WL-002',
  })
  @IsOptional()
  @Matches(PRODUCT_TOKEN_PATTERN, { message: PRODUCT_TOKEN_MESSAGE })
  @Length(1, PRODUCT_TOKEN_MAX_LENGTH)
  @IsString()
  productToken?: string;
}

/** Largest value of the UNSIGNED INT primary key. */
const MAX_PRODUCT_ID = 4_294_967_295;
const PRODUCT_ID_MESSAGE = 'id must be a positive integer';

export class ProductIdParams {
  @ApiProperty({ description: 'Product id.', example: 42, minimum: 1 })
  @Type(() => Number)
  @Max(MAX_PRODUCT_ID)
  @Min(1, { message: PRODUCT_ID_MESSAGE })
  @IsInt({ message: PRODUCT_ID_MESSAGE })
  id: number;
}

/**
 * Send exactly one of `stock` (absolute value) or `delta` (atomic relative change). Use `delta`
 * for concurrent changes such as order reservations: one conditional UPDATE applies it, so no
 * change gets lost and stock never drops below zero. Use `stock` for an inventory count.
 */
export class UpdateStockDto {
  @ApiPropertyOptional({
    description: 'New absolute stock level. Cannot be sent together with "delta".',
    example: 150,
    minimum: 0,
    maximum: MAX_STOCK,
  })
  // If both fields are missing, also validate `stock`, so an empty body gets a clear error.
  @ValidateIf((dto: UpdateStockDto) => dto.stock !== undefined || dto.delta === undefined)
  @IsDefined({ message: 'send either "stock" (absolute value) or "delta" (relative change)' })
  @Max(MAX_STOCK)
  @Min(0)
  @IsInt()
  @IsExclusiveWith('delta')
  stock?: number;

  @ApiPropertyOptional({
    description:
      'Relative change: negative to remove units, positive to add units. Cannot be 0. Cannot be sent together with "stock".',
    example: -3,
    minimum: -MAX_STOCK,
    maximum: MAX_STOCK,
  })
  @ValidateIf((dto: UpdateStockDto) => dto.delta !== undefined)
  @Max(MAX_STOCK)
  @Min(-MAX_STOCK)
  @NotEquals(0, { message: 'delta cannot be 0' })
  @IsInt()
  delta?: number;
}
