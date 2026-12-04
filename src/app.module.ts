import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { AuthModule } from './auth/auth.module.js';
import { CommonModule } from './common/common.module.js';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { LoggingModule } from './logging/logging.module.js';
import { MetricsModule } from './metrics/metrics.module.js';
import { ProductsModule } from './products/products.module.js';
import { ThrottlingModule } from './security/throttling.module.js';
import { TelemetryModule } from './telemetry/telemetry.module.js';

/**
 * Root module. The import order is the order of the global guards:
 * rate limit, then authentication (who are you?), then authorization (may you do this?).
 */
@Module({
  imports: [
    AppConfigModule,
    LoggingModule,
    MetricsModule,
    TelemetryModule,
    CommonModule,
    ThrottlingModule,
    // This service only verifies tokens (resource server): no sessions, so nothing to store.
    AuthenticationModule.forRoot({}),
    AuthorizationModule.forRoot(),
    AuthModule,
    DatabaseModule,
    HealthModule,
    ProductsModule,
  ],
})
export class AppModule {}
