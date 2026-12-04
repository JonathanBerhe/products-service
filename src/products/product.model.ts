import type { Optional } from 'sequelize';
import {
  AllowNull,
  AutoIncrement,
  Column,
  CreatedAt,
  DataType,
  Default,
  Model,
  PrimaryKey,
  Table,
  Unique,
  UpdatedAt,
} from 'sequelize-typescript';

/** A product as the rest of the application sees it: a plain, immutable record. */
export interface ProductRecord {
  readonly id: number;
  readonly productToken: string;
  readonly name: string;
  /** Exact decimal as a string, for example "19.99". */
  readonly price: string;
  readonly stock: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type ProductCreationAttributes = Optional<ProductRecord, 'id' | 'createdAt' | 'updatedAt'>;

/**
 * Sequelize model of the `products` table. Only ProductsRepository touches it: the service and
 * the controller work with {@link ProductRecord}, so persistence details stay in one place.
 * The schema itself is owned by the migrations in src/database/migrations.
 */
@Table({ tableName: 'products', timestamps: true })
export class Product
  extends Model<ProductRecord, ProductCreationAttributes>
  implements ProductRecord
{
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.INTEGER.UNSIGNED)
  declare id: number;

  @Unique('uq_products_product_token')
  @AllowNull(false)
  @Column(DataType.STRING(64))
  declare productToken: string;

  @AllowNull(false)
  @Column(DataType.STRING(255))
  declare name: string;

  @AllowNull(false)
  @Column(DataType.DECIMAL(12, 2))
  declare price: string;

  @AllowNull(false)
  @Default(0)
  @Column(DataType.INTEGER)
  declare stock: number;

  @CreatedAt
  @Column(DataType.DATE(3))
  declare createdAt: Date;

  @UpdatedAt
  @Column(DataType.DATE(3))
  declare updatedAt: Date;

  toRecord(): ProductRecord {
    return Object.freeze(this.get({ plain: true }));
  }
}
