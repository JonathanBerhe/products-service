import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './infrastructure/db/database.module.js';
import { LoggingModule } from './infrastructure/logging/logging.module.js';
import { MetricsModule } from './infrastructure/metrics/metrics.module.js';
import { TelemetryModule } from './infrastructure/telemetry/telemetry.module.js';

/** Technical foundation of the service. Feature modules build on it. */
@Module({
  imports: [AppConfigModule, LoggingModule, MetricsModule, TelemetryModule, DatabaseModule],
})
export class CoreModule {}
