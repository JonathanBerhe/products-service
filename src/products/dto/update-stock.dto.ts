import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDefined, IsInt, Max, Min, NotEquals, ValidateIf } from 'class-validator';
import { IsExclusiveWith } from '../../common/validation/is-exclusive-with.decorator.js';
import { MAX_STOCK } from '../product.constants.js';

/**
 * Exactly one of `stock` (set an absolute value) or `delta` (add or remove units atomically).
 *
 * Use `delta` when several clients change the same product at the same time, for example when
 * orders reserve units: the database applies it in one conditional UPDATE, so no change is lost
 * and the stock never goes below zero. Use `stock` for corrections such as an inventory count.
 */
export class UpdateStockDto {
  @ApiPropertyOptional({
    description: 'New absolute stock level. Cannot be sent together with "delta".',
    example: 150,
    minimum: 0,
    maximum: MAX_STOCK,
  })
  // Validate `stock` when it is present, and also when both fields are missing, so the client
  // gets one clear message instead of an empty body being accepted.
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
