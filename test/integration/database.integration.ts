import { inject } from 'vitest';
import { QueryTypes, Sequelize, UniqueConstraintError } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMigrator } from '../../src/database/migrator.js';
import { buildSequelizeOptions } from '../../src/database/sequelize-options.js';
import { toDatabaseConfig } from '../setup/mysql.global-setup.js';

const insert = (sequelize: Sequelize, values: { token: string; price: string; stock: number }) =>
  sequelize.query(
    'INSERT INTO products (productToken, name, price, stock) VALUES (:token, :name, :price, :stock)',
    { replacements: { ...values, name: 'Raw insert' } },
  );

describe('Database schema (e2e)', () => {
  let sequelize: Sequelize;

  beforeAll(() => {
    sequelize = new Sequelize(buildSequelizeOptions(toDatabaseConfig(inject('database'))));
  });

  afterAll(async () => {
    await sequelize.close();
  });

  beforeEach(async () => {
    await sequelize.query('TRUNCATE TABLE products');
  });

  it('records the applied migrations in SequelizeMeta', async () => {
    const rows = await sequelize.query<{ name: string }>('SELECT name FROM SequelizeMeta', {
      type: QueryTypes.SELECT,
    });
    expect(rows.map((row) => row.name)).toContain('20261204090000-create-products-table');
  });

  it('enforces non-negative stock in the database itself (CHECK constraint)', async () => {
    await expect(insert(sequelize, { token: 'RAW-1', price: '1.00', stock: -1 })).rejects.toThrow(
      /chk_products_stock_non_negative/,
    );
  });

  it('enforces non-negative prices in the database itself', async () => {
    await expect(insert(sequelize, { token: 'RAW-2', price: '-0.01', stock: 1 })).rejects.toThrow(
      /chk_products_price_non_negative/,
    );
  });

  it('enforces unique product tokens with an index', async () => {
    await insert(sequelize, { token: 'RAW-3', price: '1.00', stock: 1 });
    const error: unknown = await insert(sequelize, {
      token: 'RAW-3',
      price: '1.00',
      stock: 1,
    }).catch((e: unknown) => e);
    // Sequelize wraps ER_DUP_ENTRY in a UniqueConstraintError, the repository relies on that.
    expect(error).toBeInstanceOf(UniqueConstraintError);
    expect((error as UniqueConstraintError).parent.message).toContain('uq_products_product_token');
  });

  it('has the indexes that back sorting and lookups', async () => {
    const rows = await sequelize.query<{ Key_name: string }>('SHOW INDEX FROM products', {
      type: QueryTypes.SELECT,
    });
    expect(new Set(rows.map((row) => row.Key_name))).toEqual(
      new Set([
        'PRIMARY',
        'uq_products_product_token',
        'idx_products_created_at',
        'idx_products_name',
        'idx_products_price',
      ]),
    );
  });

  it('reverts and re-applies the migration cleanly', async () => {
    const migrator = createMigrator(sequelize);
    await migrator.down();
    const tablesAfterDown = await sequelize.getQueryInterface().showAllTables();
    expect(tablesAfterDown).not.toContain('products');

    await migrator.up();
    const tablesAfterUp = await sequelize.getQueryInterface().showAllTables();
    expect(tablesAfterUp).toContain('products');
    expect(await migrator.pending()).toEqual([]);
  });
});
