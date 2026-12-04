import type { Product } from '../../../domain/models/product.model.js';
import type { ProductEntity } from '../entities/product.entity.js';

/**
 * Maps a row to a frozen plain object, so the layers above cannot lazy-load data or save a model
 * instance by accident.
 */
export const toProduct = (entity: ProductEntity): Product =>
  Object.freeze(entity.get({ plain: true }));
