import { DataTypes, Op, literal } from 'sequelize';
import type { Migration } from '../migration.types.js';

/**
 * Creates the `products` table described by the specification: id, productToken, name, price,
 * stock, plus audit timestamps. Column names stay in camelCase, as the specification names them.
 */
export const createProductsTable: Migration = {
  name: '20261204090000-create-products-table',

  async up({ context: queryInterface }) {
    await queryInterface.createTable(
      'products',
      {
        id: {
          type: DataTypes.INTEGER.UNSIGNED,
          autoIncrement: true,
          primaryKey: true,
          allowNull: false,
        },
        // ASCII with a binary collation: tokens compare byte by byte (case-sensitive) and the
        // unique index stays small (1 byte per character instead of 4 with utf8mb4).
        productToken: {
          type: 'VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin',
          allowNull: false,
        },
        name: {
          type: DataTypes.STRING(255),
          allowNull: false,
        },
        price: {
          type: DataTypes.DECIMAL(12, 2),
          allowNull: false,
        },
        stock: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        createdAt: {
          type: DataTypes.DATE(3),
          allowNull: false,
          defaultValue: literal('CURRENT_TIMESTAMP(3)'),
        },
        updatedAt: {
          type: DataTypes.DATE(3),
          allowNull: false,
          defaultValue: literal('CURRENT_TIMESTAMP(3)'),
        },
      },
      { engine: 'InnoDB', charset: 'utf8mb4', collate: 'utf8mb4_0900_ai_ci' },
    );

    await queryInterface.addIndex('products', ['productToken'], {
      name: 'uq_products_product_token',
      unique: true,
    });
    // Indexes for the sortable columns of GET /products. InnoDB appends the primary key to every
    // secondary index, so ORDER BY <column>, id is served by the index alone.
    await queryInterface.addIndex('products', ['createdAt'], { name: 'idx_products_created_at' });
    await queryInterface.addIndex('products', ['name'], { name: 'idx_products_name' });
    await queryInterface.addIndex('products', ['price'], { name: 'idx_products_price' });

    // The database enforces the invariants too, not only the API (defense in depth).
    await queryInterface.addConstraint('products', {
      type: 'check',
      name: 'chk_products_stock_non_negative',
      fields: ['stock'],
      where: { stock: { [Op.gte]: 0 } },
    });
    await queryInterface.addConstraint('products', {
      type: 'check',
      name: 'chk_products_price_non_negative',
      fields: ['price'],
      where: { price: { [Op.gte]: 0 } },
    });
  },

  async down({ context: queryInterface }) {
    await queryInterface.dropTable('products');
  },
};
