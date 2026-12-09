import { ApiProperty } from '@nestjs/swagger';
import type { Page } from '../../../domain/models/page.model.js';
import type { Product } from '../../../domain/models/product.model.js';
import { centsToDecimal } from '../../http/money.js';
import { buildPageMeta, PageMetaDto } from '../../http/pagination/page-meta.dto.js';

export class ProductResponseDto {
  @ApiProperty({ example: 42 })
  id: number;

  @ApiProperty({ example: 'MS-WL-002' })
  productToken: string;

  @ApiProperty({ example: 'Wireless Mouse' })
  name: string;

  @ApiProperty({
    example: 24.99,
    type: 'number',
    description:
      'Unit price as a JSON number with up to 2 decimal places, converted from the integer cents that the service stores. 89.90 shows as 89.9.',
  })
  price: number;

  @ApiProperty({ example: 340 })
  stock: number;

  @ApiProperty({ example: '2026-12-04T10:15:30.123Z', format: 'date-time' })
  createdAt: string;

  @ApiProperty({ example: '2026-12-04T10:15:30.123Z', format: 'date-time' })
  updatedAt: string;

  static from(record: Product): ProductResponseDto {
    return {
      id: record.id,
      productToken: record.productToken,
      name: record.name,
      price: centsToDecimal(record.priceCents),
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

  static from(page: Page<Product>): PaginatedProductsResponseDto {
    return {
      data: page.items.map((item) => ProductResponseDto.from(item)),
      meta: buildPageMeta(page),
    };
  }
}
