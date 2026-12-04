import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** Largest value of the UNSIGNED INT primary key. */
const MAX_PRODUCT_ID = 4_294_967_295;

export class ProductIdParams {
  @ApiProperty({ description: 'Product id.', example: 42, minimum: 1 })
  @Type(() => Number)
  @Max(MAX_PRODUCT_ID)
  @Min(1, { message: 'id must be a positive integer' })
  @IsInt({ message: 'id must be a positive integer' })
  id: number;
}
