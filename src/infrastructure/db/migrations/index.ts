import type { Migration } from '../migration.types.js';
import { createProductsTable } from './20261204090000-create-products-table.js';
import { storePriceAsIntegerCents } from './20261209120000-store-price-as-integer-cents.js';

/**
 * Every migration, in run order. An explicit list (not a glob) is typed and works from `src` and
 * `dist`. Append new migrations at the end. Never edit or reorder an applied migration.
 */
export const migrations: readonly Migration[] = [createProductsTable, storePriceAsIntegerCents];
