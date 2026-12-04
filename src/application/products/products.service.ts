import { Inject, Injectable } from '@nestjs/common';
import {
  InsufficientStockError,
  ProductNotFoundError,
  StockLimitExceededError,
} from '../../domain/errors/product.errors.js';
import type { Page } from '../../domain/models/page.model.js';
import { MAX_STOCK, type Product, type StockChange } from '../../domain/models/product.model.js';
import {
  PRODUCTS_REPOSITORY_TOKEN,
  type IProductsRepository,
  type NewProduct,
  type ProductPageQuery,
} from '../../domain/repositories/products.repository.interface.js';
import { Traced } from '../../shared/tracing/traced.decorator.js';
import { ProductsMetrics } from './products.metrics.js';

/**
 * Product use cases. It turns repository outcomes into domain errors and records business
 * metrics. It knows nothing about HTTP or SQL.
 */
@Injectable()
export class ProductsService {
  constructor(
    @Inject(PRODUCTS_REPOSITORY_TOKEN) private readonly repository: IProductsRepository,
    private readonly metrics: ProductsMetrics,
  ) {}

  @Traced()
  async create(input: NewProduct): Promise<Product> {
    const product = await this.repository.create(input);
    this.metrics.recordCreated();
    return product;
  }

  @Traced()
  async list(query: ProductPageQuery): Promise<Page<Product>> {
    return this.repository.findPage(query);
  }

  @Traced()
  async getById(id: number): Promise<Product> {
    const product = await this.repository.findById(id);
    if (!product) {
      throw new ProductNotFoundError(id);
    }
    return product;
  }

  @Traced()
  async updateStock(id: number, change: StockChange): Promise<Product> {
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
