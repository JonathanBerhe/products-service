import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { AppConfigService } from '../config/config.module.js';

/**
 * Per-client rate limit (fixed window, keyed by client IP). Imported before the
 * authentication module, so its guard runs first and also limits token guessing.
 *
 * The counters live in process memory: each instance counts on its own. With several
 * instances, move them to Redis (see docs/adr/0008-rate-limiting.md).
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
