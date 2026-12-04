/**
 * Inserts a few demo products. Running it twice is safe: rows whose productToken already exists
 * are skipped (INSERT IGNORE). For local development and demos only.
 *
 *   node dist/database/cli/seed.js
 */
import { Sequelize, type QueryOptions } from 'sequelize';
import { loadDatabaseConfiguration } from '../../config/configuration.js';
import { buildSequelizeOptions } from '../sequelize-options.js';
import { loadDotEnvForCli } from './load-env.js';

const DEMO_PRODUCTS = [
  { productToken: 'KB-MECH-001', name: 'Mechanical Keyboard', price: '89.90', stock: 120 },
  { productToken: 'MS-WL-002', name: 'Wireless Mouse', price: '24.99', stock: 340 },
  { productToken: 'MN-27-4K', name: '27" 4K Monitor', price: '329.00', stock: 45 },
  { productToken: 'HD-NC-010', name: 'Noise Cancelling Headphones', price: '199.50', stock: 80 },
  { productToken: 'CB-USBC-2M', name: 'USB-C Cable 2 m', price: '9.99', stock: 1000 },
  { productToken: 'DK-TB4-PRO', name: 'Thunderbolt 4 Dock', price: '249.00', stock: 0 },
  { productToken: 'WC-HD-1080', name: 'HD Webcam', price: '59.00', stock: 150 },
  { productToken: 'SSD-NVME-1T', name: 'NVMe SSD 1 TB', price: '74.90', stock: 210 },
];

async function main(): Promise<void> {
  loadDotEnvForCli();
  const database = loadDatabaseConfiguration(process.env);
  const sequelize = new Sequelize(buildSequelizeOptions(database));
  try {
    const now = new Date();
    // Supported by the MySQL query generator (INSERT IGNORE), missing from the typings.
    const options: QueryOptions & { ignoreDuplicates: boolean } = { ignoreDuplicates: true };
    await sequelize.getQueryInterface().bulkInsert(
      'products',
      DEMO_PRODUCTS.map((product) => ({ ...product, createdAt: now, updatedAt: now })),
      options,
    );
    console.log(`Seeded up to ${DEMO_PRODUCTS.length} demo products (existing tokens skipped).`);
  } finally {
    await sequelize.close();
  }
}

main().catch((error: unknown) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});
