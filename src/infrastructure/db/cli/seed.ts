/**
 * Inserts demo products, for local development and demos only. INSERT IGNORE skips the tokens
 * that exist, so you can run it more than once.
 *
 *   node dist/infrastructure/db/cli/seed.js
 */
import { Sequelize, type QueryOptions } from 'sequelize';
import { loadDatabaseConfiguration } from '../../../config/configuration.js';
import { buildSequelizeOptions } from '../sequelize-options.js';
import { loadDotEnvForCli } from './load-env.js';

const DEMO_PRODUCTS = [
  { productToken: 'KB-MECH-001', name: 'Mechanical Keyboard', priceCents: 8990, stock: 120 },
  { productToken: 'MS-WL-002', name: 'Wireless Mouse', priceCents: 2499, stock: 340 },
  { productToken: 'MN-27-4K', name: '27" 4K Monitor', priceCents: 32900, stock: 45 },
  { productToken: 'HD-NC-010', name: 'Noise Cancelling Headphones', priceCents: 19950, stock: 80 },
  { productToken: 'CB-USBC-2M', name: 'USB-C Cable 2 m', priceCents: 999, stock: 1000 },
  { productToken: 'DK-TB4-PRO', name: 'Thunderbolt 4 Dock', priceCents: 24900, stock: 0 },
  { productToken: 'WC-HD-1080', name: 'HD Webcam', priceCents: 5900, stock: 150 },
  { productToken: 'SSD-NVME-1T', name: 'NVMe SSD 1 TB', priceCents: 7490, stock: 210 },
];

async function main(): Promise<void> {
  loadDotEnvForCli();
  const database = loadDatabaseConfiguration(process.env);
  const sequelize = new Sequelize(buildSequelizeOptions(database));
  try {
    const now = new Date();
    // The MySQL dialect supports this option (INSERT IGNORE), but the typings do not have it.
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
