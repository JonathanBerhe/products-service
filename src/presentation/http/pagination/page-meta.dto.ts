import { ApiProperty } from '@nestjs/swagger';
import type { Page } from '../../../domain/models/page.model.js';

export class PageMetaDto {
  @ApiProperty({ example: 2, description: 'Current page, starting at 1.' })
  page: number;

  @ApiProperty({ example: 20, description: 'Maximum number of items per page.' })
  limit: number;

  @ApiProperty({ example: 57, description: 'Number of items that match the query, on all pages.' })
  totalItems: number;

  @ApiProperty({ example: 3 })
  totalPages: number;

  @ApiProperty({ example: true })
  hasNextPage: boolean;

  @ApiProperty({ example: true })
  hasPreviousPage: boolean;
}

export function buildPageMeta({
  page,
  limit,
  totalItems,
}: Omit<Page<unknown>, 'items'>): PageMetaDto {
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1 && totalPages > 0,
  };
}
