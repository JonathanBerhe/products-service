import { DataTypes, Op, type QueryInterface } from 'sequelize';
import type { Migration } from '../migration.types.js';

/** Largest price, 9,999,999,999.99, in cents. A migration keeps its own copy of each value. */
const MAX_PRICE_CENTS = 999_999_999_999;

/** On MySQL, removeConstraint() sends DROP INDEX, which cannot remove a CHECK constraint. */
const dropCheck = (queryInterface: QueryInterface, name: string) =>
  queryInterface.sequelize.query(`ALTER TABLE \`products\` DROP CHECK \`${name}\``);

/**
 * Replaces `price DECIMAL(12,2)` with `priceCents BIGINT`, so no layer stores money as a fraction.
 * MySQL multiplies DECIMAL values exactly, so every existing price keeps its value.
 */
export const storePriceAsIntegerCents: Migration = {
  name: '20261209120000-store-price-as-integer-cents',

  async up({ context: queryInterface }) {
    await queryInterface.addColumn('products', 'priceCents', {
      type: DataTypes.BIGINT,
      allowNull: true,
    });
    await queryInterface.sequelize.query('UPDATE products SET priceCents = price * 100');
    await queryInterface.changeColumn('products', 'priceCents', {
      type: DataTypes.BIGINT,
      allowNull: false,
    });
    await dropCheck(queryInterface, 'chk_products_price_non_negative');
    await queryInterface.removeIndex('products', 'idx_products_price');
    await queryInterface.removeColumn('products', 'price');
    await queryInterface.addIndex('products', ['priceCents'], { name: 'idx_products_price_cents' });
    await queryInterface.addConstraint('products', {
      type: 'check',
      name: 'chk_products_price_cents_range',
      fields: ['priceCents'],
      where: { priceCents: { [Op.between]: [0, MAX_PRICE_CENTS] } },
    });
  },

  async down({ context: queryInterface }) {
    await queryInterface.addColumn('products', 'price', {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    });
    await queryInterface.sequelize.query('UPDATE products SET price = priceCents / 100');
    await queryInterface.changeColumn('products', 'price', {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
    });
    await dropCheck(queryInterface, 'chk_products_price_cents_range');
    await queryInterface.removeIndex('products', 'idx_products_price_cents');
    await queryInterface.removeColumn('products', 'priceCents');
    await queryInterface.addIndex('products', ['price'], { name: 'idx_products_price' });
    await queryInterface.addConstraint('products', {
      type: 'check',
      name: 'chk_products_price_non_negative',
      fields: ['price'],
      where: { price: { [Op.gte]: 0 } },
    });
  },
};
