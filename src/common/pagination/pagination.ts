import { ApiProperty } from '@nestjs/swagger';

export interface PageRequest {
  page: number;
  limit: number;
}

export interface Page<T> {
  items: T[];
  totalItems: number;
  page: number;
  limit: number;
}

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

export const toOffset = ({ page, limit }: PageRequest): number => (page - 1) * limit;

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
