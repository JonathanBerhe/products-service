import type { Page, PageRequest } from '../models/page.model.js';
import type { Product, ProductSort } from '../models/product.model.js';

export interface NewProduct {
  productToken: string;
  name: string;
  priceCents: number;
  stock: number;
}

export interface ProductPageQuery extends PageRequest, ProductSort {
  /** Filter: only the product with this exact token. */
  productToken?: string;
}

/** Outcome of an atomic stock adjustment. Expected outcomes are values, not exceptions. */
export type StockAdjustmentResult =
  | { status: 'updated'; product: Product }
  | { status: 'not_found' }
  | { status: 'insufficient_stock'; currentStock: number }
  | { status: 'limit_exceeded'; currentStock: number };

/**
 * Product persistence. Services receive it through {@link PRODUCTS_REPOSITORY_TOKEN},
 * so they never see SQL.
 */
export interface IProductsRepository {
  /** Throws DuplicateProductTokenError when the token is taken. */
  create(input: NewProduct): Promise<Product>;
  findById(id: number): Promise<Product | null>;
  findPage(query: ProductPageQuery): Promise<Page<Product>>;
  /** Returns null when the product does not exist. */
  setStock(id: number, stock: number): Promise<Product | null>;
  /** Adds `delta` to the stock atomically and keeps it between 0 and MAX_STOCK. */
  adjustStock(id: number, delta: number): Promise<StockAdjustmentResult>;
  /** Returns false when the product does not exist. */
  delete(id: number): Promise<boolean>;
}

export const PRODUCTS_REPOSITORY_TOKEN = Symbol('IProductsRepository');
