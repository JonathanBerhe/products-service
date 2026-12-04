import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import type { AppConfigService } from '../../../config/config.module.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [
    TerminusModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => ({
        errorLogStyle: 'json',
        // After SIGTERM, keep serving this long while /health/ready reports "shutting_down".
        // The load balancer then stops sending traffic before the process exits.
        gracefulShutdownTimeoutMs: config.get('app', { infer: true }).shutdownGraceMs,
      }),
    }),
  ],
  controllers: [HealthController],
})
export class HealthRestModule {}
