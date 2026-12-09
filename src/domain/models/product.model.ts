import type { SortOrder } from './page.model.js';

/** A product as the application sees it: a plain, immutable record. */
export interface Product {
  readonly id: number;
  readonly productToken: string;
  readonly name: string;
  /** Integer number of cents, for example 1999 for 19.99. */
  readonly priceCents: number;
  readonly stock: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Largest stock: the maximum of the signed 32-bit INT stock column. */
export const MAX_STOCK = 2_147_483_647;

export const PRODUCT_SORT_FIELDS = ['createdAt', 'name', 'price'] as const;
export type ProductSortField = (typeof PRODUCT_SORT_FIELDS)[number];

export interface ProductSort {
  sortBy: ProductSortField;
  order: SortOrder;
}

/** A stock update: either an absolute value or a relative change. */
export type StockChange = { kind: 'set'; stock: number } | { kind: 'adjust'; delta: number };
