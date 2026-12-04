import { Injectable } from '@nestjs/common';
import type { Page } from '../common/pagination/pagination.js';
import { Traced } from '../common/tracing/traced.decorator.js';
import { MAX_STOCK } from './product.constants.js';
import {
  InsufficientStockError,
  ProductNotFoundError,
  StockLimitExceededError,
} from './product.errors.js';
import type { ProductRecord } from './product.model.js';
import { ProductsMetrics } from './products.metrics.js';
import {
  ProductsRepository,
  type NewProduct,
  type ProductPageQuery,
} from './products.repository.js';

/** A stock update: either an absolute value or a relative change. */
export type StockChange = { kind: 'set'; stock: number } | { kind: 'adjust'; delta: number };

/**
 * Business operations on products. It decides what each outcome means (for example "not
 * enough stock" is a conflict) and records business metrics. It knows nothing about HTTP or SQL.
 */
@Injectable()
export class ProductsService {
  constructor(
    private readonly repository: ProductsRepository,
    private readonly metrics: ProductsMetrics,
  ) {}

  @Traced()
  async create(input: NewProduct): Promise<ProductRecord> {
    const product = await this.repository.create(input);
    this.metrics.recordCreated();
    return product;
  }

  @Traced()
  async list(query: ProductPageQuery): Promise<Page<ProductRecord>> {
    return this.repository.findPage(query);
  }

  @Traced()
  async getById(id: number): Promise<ProductRecord> {
    const product = await this.repository.findById(id);
    if (!product) {
      throw new ProductNotFoundError(id);
    }
    return product;
  }

  @Traced()
  async updateStock(id: number, change: StockChange): Promise<ProductRecord> {
    if (change.kind === 'set') {
      const product = await this.repository.setStock(id, change.stock);
      if (!product) {
        throw new ProductNotFoundError(id);
      }
      this.metrics.recordStockChange('set', 'applied');
      return product;
    }

    const result = await this.repository.adjustStock(id, change.delta);
    switch (result.status) {
      case 'updated':
        this.metrics.recordStockChange('adjust', 'applied');
        return result.product;
      case 'not_found':
        throw new ProductNotFoundError(id);
      case 'insufficient_stock':
        this.metrics.recordStockChange('adjust', 'insufficient_stock');
        throw new InsufficientStockError(id, result.currentStock, change.delta);
      case 'limit_exceeded':
        this.metrics.recordStockChange('adjust', 'limit_exceeded');
        throw new StockLimitExceededError(id, result.currentStock, change.delta, MAX_STOCK);
      default: {
        const unhandled: never = result;
        throw new Error(`Unhandled stock adjustment result: ${JSON.stringify(unhandled)}`);
      }
    }
  }

  @Traced()
  async remove(id: number): Promise<void> {
    const deleted = await this.repository.delete(id);
    if (!deleted) {
      throw new ProductNotFoundError(id);
    }
    this.metrics.recordDeleted();
  }
}
