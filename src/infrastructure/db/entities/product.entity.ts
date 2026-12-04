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
import type { Product } from '../../../domain/models/product.model.js';

export type ProductCreationAttributes = Optional<Product, 'id' | 'createdAt' | 'updatedAt'>;

/**
 * Sequelize model of the `products` table. Only the infrastructure layer uses it: the repository
 * maps each row to a plain {@link Product}. The migrations in ../migrations own the schema.
 */
@Table({ tableName: 'products', timestamps: true })
export class ProductEntity extends Model<Product, ProductCreationAttributes> implements Product {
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
}
