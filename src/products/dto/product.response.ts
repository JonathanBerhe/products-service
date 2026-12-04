import { ApiProperty } from '@nestjs/swagger';
import { PageMetaDto, type Page } from '../../common/pagination/pagination.js';
import { buildPageMeta } from '../../common/pagination/pagination.js';
import type { ProductRecord } from '../product.model.js';

export class ProductResponseDto {
  @ApiProperty({ example: 42 })
  id: number;

  @ApiProperty({ example: 'MS-WL-002' })
  productToken: string;

  @ApiProperty({ example: 'Wireless Mouse' })
  name: string;

  @ApiProperty({
    example: '24.99',
    type: 'string',
    format: 'decimal',
    description: 'Exact decimal with 2 decimal places.',
  })
  price: string;

  @ApiProperty({ example: 340 })
  stock: number;

  @ApiProperty({ example: '2026-12-04T10:15:30.123Z', format: 'date-time' })
  createdAt: string;

  @ApiProperty({ example: '2026-12-04T10:15:30.123Z', format: 'date-time' })
  updatedAt: string;

  static from(record: ProductRecord): ProductResponseDto {
    return {
      id: record.id,
      productToken: record.productToken,
      name: record.name,
      price: record.price,
      stock: record.stock,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  }
}

export class PaginatedProductsResponseDto {
  @ApiProperty({ type: [ProductResponseDto] })
  data: ProductResponseDto[];

  @ApiProperty({ type: PageMetaDto })
  meta: PageMetaDto;

  static from(page: Page<ProductRecord>): PaginatedProductsResponseDto {
    return {
      data: page.items.map((item) => ProductResponseDto.from(item)),
      meta: buildPageMeta(page),
    };
  }
}
