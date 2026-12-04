/** A page request: `page` starts at 1. */
export interface PageRequest {
  page: number;
  limit: number;
}

/** One page of items. `totalItems` counts all items that match the query. */
export interface Page<T> {
  items: T[];
  totalItems: number;
  page: number;
  limit: number;
}

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

export const toOffset = ({ page, limit }: PageRequest): number => (page - 1) * limit;
