import { QueryTypes, Sequelize } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { createMigrator } from '../../src/infrastructure/db/migrator.js';
import { buildSequelizeOptions } from '../../src/infrastructure/db/sequelize-options.js';
import { toDatabaseConfig } from '../setup/mysql.global-setup.js';

const insert = (sequelize: Sequelize, values: { token: string; cents: number; stock: number }) =>
  sequelize.query(
    'INSERT INTO products (productToken, name, priceCents, stock) VALUES (:token, :name, :cents, :stock)',
    { replacements: { ...values, name: 'Raw insert' } },
  );

describe('Database schema', () => {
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
    await expect(insert(sequelize, { token: 'RAW-1', cents: 100, stock: -1 })).rejects.toThrow(
      /chk_products_stock_non_negative/,
    );
  });

  it.each([-1, 1_000_000_000_000])(
    'refuses %j cents in the database itself (CHECK constraint)',
    async (cents) => {
      await expect(insert(sequelize, { token: 'RAW-2', cents, stock: 1 })).rejects.toThrow(
        /chk_products_price_cents_range/,
      );
    },
  );

  it('converts existing DECIMAL prices to cents exactly (migration down, then up)', async () => {
    const migrator = createMigrator(sequelize);
    try {
      await migrator.down();
      await sequelize.query(
        "INSERT INTO products (productToken, name, price, stock) VALUES ('OLD-1', 'Old row', 4.35, 1)",
      );
    } finally {
      await migrator.up();
    }
    const rows = await sequelize.query<{ priceCents: string }>(
      "SELECT priceCents FROM products WHERE productToken = 'OLD-1'",
      { type: QueryTypes.SELECT },
    );
    // A raw query returns BIGINT as text. The entity getter turns it into a number.
    expect(rows).toEqual([{ priceCents: '435' }]);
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
        'idx_products_price_cents',
      ]),
    );
  });

  it('reverts and re-applies every migration cleanly', async () => {
    const migrator = createMigrator(sequelize);
    try {
      await migrator.down({ to: 0 });
      expect(await sequelize.getQueryInterface().showAllTables()).not.toContain('products');
    } finally {
      await migrator.up();
    }
    expect(await sequelize.getQueryInterface().showAllTables()).toContain('products');
    expect(await migrator.pending()).toEqual([]);
  });
});
