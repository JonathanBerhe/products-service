import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PRODUCTS_REPOSITORY_TOKEN } from '../domain/repositories/products.repository.interface.js';
import { ProductEntity } from './db/entities/product.entity.js';
import { ProductsRepository } from './db/repositories/products.repository.js';

/**
 * Binds the domain repository interfaces to their Sequelize implementations.
 * The connection comes from DatabaseModule in CoreModule.
 */
@Module({
  imports: [SequelizeModule.forFeature([ProductEntity])],
  providers: [{ provide: PRODUCTS_REPOSITORY_TOKEN, useClass: ProductsRepository }],
  exports: [PRODUCTS_REPOSITORY_TOKEN],
})
export class InfrastructureModule {}
