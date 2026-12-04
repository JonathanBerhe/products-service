import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { AppConfigService } from '../../config/config.module.js';

/**
 * Rate limit per client IP (fixed window). Import it before the authentication module, so its
 * guard runs first and also limits token guessing. Each instance counts in its own memory: if you
 * run several instances, move the counters to Redis (see docs/adr/0003-api-errors-and-security.md).
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => {
        const { ttlMs, limit } = config.get('rateLimit', { infer: true });
        return { throttlers: [{ name: 'default', ttl: ttlMs, limit }] };
      },
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class ThrottlingModule {}
