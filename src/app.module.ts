import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { CoreModule } from './core.module.js';
import { AuthModule } from './infrastructure/auth/auth.module.js';
import { RequestHandlingModule } from './presentation/http/request-handling.module.js';
import { ThrottlingModule } from './presentation/http/throttling.module.js';
import { HealthRestModule } from './presentation/rest/health/health-rest.module.js';
import { MetricsRestModule } from './presentation/rest/metrics/metrics-rest.module.js';
import { ProductsRestModule } from './presentation/rest/products/products-rest.module.js';

/**
 * Root module. The import order sets the order of the global guards: rate limit, then
 * authentication, then authorization.
 */
@Module({
  imports: [
    CoreModule,
    RequestHandlingModule,
    ThrottlingModule,
    // This service only validates tokens (resource server). It has no sessions to store.
    AuthenticationModule.forRoot({}),
    AuthorizationModule.forRoot(),
    AuthModule,
    // Route order of the OpenAPI document: /metrics, /health, then the API.
    MetricsRestModule,
    HealthRestModule,
    ProductsRestModule,
  ],
})
export class AppModule {}
