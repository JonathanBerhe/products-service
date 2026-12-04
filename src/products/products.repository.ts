import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, UniqueConstraintError, literal, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { toOffset, type Page } from '../common/pagination/pagination.js';
import { Traced } from '../common/tracing/traced.decorator.js';
import type { ProductSortField, SortOrder } from './dto/list-products.query.js';
import { MAX_STOCK } from './product.constants.js';
import { DuplicateProductTokenError } from './product.errors.js';
import { Product, type ProductRecord } from './product.model.js';

export interface NewProduct {
  productToken: string;
  name: string;
  price: string;
  stock: number;
}

export interface ProductPageQuery {
  page: number;
  limit: number;
  sortBy: ProductSortField;
  order: SortOrder;
  productToken?: string;
}

/** Outcome of an atomic stock adjustment. Expected outcomes are values, not exceptions. */
export type StockAdjustmentResult =
  | { status: 'updated'; product: ProductRecord }
  | { status: 'not_found' }
  | { status: 'insufficient_stock'; currentStock: number }
  | { status: 'limit_exceeded'; currentStock: number };

/**
 * The only class that talks to Sequelize. It hides queries, transactions and driver errors
 * behind a small API of plain records, which keeps ProductsService free of persistence details
 * and easy to unit test.
 */
@Injectable()
export class ProductsRepository {
  constructor(
    @InjectModel(Product) private readonly products: typeof Product,
    private readonly sequelize: Sequelize,
  ) {}

  @Traced()
  async create(input: NewProduct): Promise<ProductRecord> {
    try {
      const product = await this.products.create({ ...input });
      return product.toRecord();
    } catch (error) {
      // The unique index is the source of truth: a "check then insert" would race.
      if (error instanceof UniqueConstraintError) {
        throw new DuplicateProductTokenError(input.productToken);
      }
      throw error;
    }
  }

  @Traced()
  async findById(id: number): Promise<ProductRecord | null> {
    const product = await this.products.findByPk(id);
    return product ? product.toRecord() : null;
  }

  @Traced()
  async findPage(query: ProductPageQuery): Promise<Page<ProductRecord>> {
    const where: WhereOptions<ProductRecord> = query.productToken
      ? { productToken: query.productToken }
      : {};
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    const { rows, count } = await this.products.findAndCountAll({
      where,
      // `id` breaks ties, so the order is stable and no row shows up on two pages.
      order: [
        [query.sortBy, direction],
        ['id', direction],
      ],
      limit: query.limit,
      offset: toOffset(query),
    });
    return {
      items: rows.map((row) => row.toRecord()),
      totalItems: count,
      page: query.page,
      limit: query.limit,
    };
  }

  /** Sets an absolute stock level. Returns null when the product does not exist. */
  @Traced()
  async setStock(id: number, stock: number): Promise<ProductRecord | null> {
    return this.sequelize.transaction(async (transaction) => {
      await this.products.update({ stock }, { where: { id }, transaction });
      // Inside the same transaction the read sees our own write, and the row stays locked.
      const product = await this.products.findByPk(id, { transaction });
      return product ? product.toRecord() : null;
    });
  }

  /**
   * Adds `delta` to the stock in one conditional UPDATE:
   *
   *   UPDATE products SET stock = stock + :delta WHERE id = :id AND stock >= -:delta
   *
   * MySQL locks the row and checks the condition atomically, so concurrent orders can never
   * oversell and no update is lost. There is no read-modify-write race to protect against.
   */
  @Traced()
  async adjustStock(id: number, delta: number): Promise<StockAdjustmentResult> {
    const withinBounds = delta < 0 ? { [Op.gte]: -delta } : { [Op.lte]: MAX_STOCK - delta };

    return this.sequelize.transaction(async (transaction) => {
      const [affectedRows] = await this.products.update(
        // `delta` is a validated integer, and escape() quotes it anyway (defense in depth).
        { stock: literal(`\`stock\` + ${this.sequelize.escape(delta)}`) },
        { where: { id, stock: withinBounds }, transaction },
      );

      const product = await this.products.findByPk(id, { transaction });
      if (!product) {
        return { status: 'not_found' };
      }
      if (affectedRows === 1) {
        return { status: 'updated', product: product.toRecord() };
      }
      return delta < 0
        ? { status: 'insufficient_stock', currentStock: product.stock }
        : { status: 'limit_exceeded', currentStock: product.stock };
    });
  }

  /** Returns false when there was nothing to delete. */
  @Traced()
  async delete(id: number): Promise<boolean> {
    const deletedRows = await this.products.destroy({ where: { id } });
    return deletedRows > 0;
  }
}
