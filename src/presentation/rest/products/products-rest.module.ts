import { Module } from '@nestjs/common';
import { ProductsApplicationModule } from '../../../application/products/products-application.module.js';
import { ProductPolicy } from './product.policy.js';
import { ProductsController } from './products.controller.js';

@Module({
  imports: [ProductsApplicationModule],
  controllers: [ProductsController],
  providers: [ProductPolicy],
})
export class ProductsRestModule {}
