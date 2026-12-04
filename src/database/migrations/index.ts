import type { Migration } from '../migration.types.js';
import { createProductsTable } from './20261204090000-create-products-table.js';

/**
 * Every migration, in the order it runs. An explicit list (instead of a glob) is type-checked,
 * works the same from `src` and `dist`, and cannot pick up stray files.
 * Append new migrations at the end. Never edit or reorder one that already ran in production.
 */
export const migrations: readonly Migration[] = [createProductsTable];
