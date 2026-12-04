import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../../infrastructure/infrastructure.module.js';
import { ProductsMetrics } from './products.metrics.js';
import { ProductsService } from './products.service.js';

/** Business logic of the products feature. */
@Module({
  imports: [InfrastructureModule],
  providers: [ProductsService, ProductsMetrics],
  exports: [ProductsService],
})
export class ProductsApplicationModule {}
