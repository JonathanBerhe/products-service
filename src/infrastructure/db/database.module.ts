import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import type { AppConfigService } from '../../config/config.module.js';
import { DatabaseMetrics } from './database.metrics.js';
import { buildSequelizeOptions } from './sequelize-options.js';

@Module({
  imports: [
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => {
        const db = config.get('database', { infer: true });
        const logger = new Logger('Sequelize');
        return {
          ...buildSequelizeOptions(
            db,
            undefined,
            db.logQueries ? (sql, durationMs) => logger.debug({ sql, durationMs }) : undefined,
          ),
          // Models register themselves with SequelizeModule.forFeature() in their own module.
          autoLoadModels: true,
          // Migrations (src/infrastructure/db/migrations) own the schema, never sync().
          synchronize: false,
          retryAttempts: db.connectRetry.attempts,
          retryDelay: db.connectRetry.delayMs,
          autoCloseConnection: true,
        };
      },
    }),
  ],
  providers: [DatabaseMetrics],
})
export class DatabaseModule {}
