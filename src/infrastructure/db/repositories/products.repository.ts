import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, UniqueConstraintError, literal, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { DuplicateProductTokenError } from '../../../domain/errors/product.errors.js';
import { toOffset, type Page } from '../../../domain/models/page.model.js';
import {
  MAX_STOCK,
  type Product,
  type ProductSortField,
} from '../../../domain/models/product.model.js';
import type {
  IProductsRepository,
  NewProduct,
  ProductPageQuery,
  StockAdjustmentResult,
} from '../../../domain/repositories/products.repository.interface.js';
import { Traced } from '../../../shared/tracing/traced.decorator.js';
import { ProductEntity } from '../entities/product.entity.js';
import { toProduct } from '../mappers/product.mapper.js';

/** The column behind each sort field of the API. */
const SORT_COLUMNS: Record<ProductSortField, keyof Product> = {
  createdAt: 'createdAt',
  name: 'name',
  price: 'priceCents',
};

/** Sequelize implementation of {@link IProductsRepository}. It returns plain, frozen records. */
@Injectable()
export class ProductsRepository implements IProductsRepository {
  constructor(
    @InjectModel(ProductEntity) private readonly products: typeof ProductEntity,
    private readonly sequelize: Sequelize,
  ) {}

  @Traced()
  async create(input: NewProduct): Promise<Product> {
    try {
      const product = await this.products.create({ ...input });
      return toProduct(product);
    } catch (error) {
      // The unique index decides. A "check then insert" has a race condition.
      if (error instanceof UniqueConstraintError) {
        throw new DuplicateProductTokenError(input.productToken);
      }
      throw error;
    }
  }

  @Traced()
  async findById(id: number): Promise<Product | null> {
    const product = await this.products.findByPk(id);
    return product ? toProduct(product) : null;
  }

  @Traced()
  async findPage(query: ProductPageQuery): Promise<Page<Product>> {
    const where: WhereOptions<Product> = query.productToken
      ? { productToken: query.productToken }
      : {};
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    const { rows, count } = await this.products.findAndCountAll({
      where,
      // `id` breaks ties, so the order is stable and no row shows up on two pages.
      order: [
        [SORT_COLUMNS[query.sortBy], direction],
        ['id', direction],
      ],
      limit: query.limit,
      offset: toOffset(query),
    });
    return {
      items: rows.map((row) => toProduct(row)),
      totalItems: count,
      page: query.page,
      limit: query.limit,
    };
  }

  @Traced()
  async setStock(id: number, stock: number): Promise<Product | null> {
    return this.sequelize.transaction(async (transaction) => {
      await this.products.update({ stock }, { where: { id }, transaction });
      // In the same transaction, the read sees the write, and the row stays locked.
      const product = await this.products.findByPk(id, { transaction });
      return product ? toProduct(product) : null;
    });
  }

  /**
   * One conditional UPDATE: MySQL locks the row and evaluates the bounds atomically, so
   * concurrent orders never oversell and no update is lost (ADR 0002).
   */
  @Traced()
  async adjustStock(id: number, delta: number): Promise<StockAdjustmentResult> {
    const withinBounds = delta < 0 ? { [Op.gte]: -delta } : { [Op.lte]: MAX_STOCK - delta };

    return this.sequelize.transaction(async (transaction) => {
      // Not Model.increment(): on MySQL it returns [[result, affectedRows]], which its typings
      // do not describe. update() returns a typed [affectedRows].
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
        return { status: 'updated', product: toProduct(product) };
      }
      return delta < 0
        ? { status: 'insufficient_stock', currentStock: product.stock }
        : { status: 'limit_exceeded', currentStock: product.stock };
    });
  }

  @Traced()
  async delete(id: number): Promise<boolean> {
    const deletedRows = await this.products.destroy({ where: { id } });
    return deletedRows > 0;
  }
}
