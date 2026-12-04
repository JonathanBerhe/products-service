import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule, ConfigService } from '@nestjs/config';
import type { AppConfig } from './configuration.js';
import { loadConfiguration } from './configuration.js';

/** Typed accessor: `config.get('database', { infer: true })` returns `DatabaseConfig`. */
export type AppConfigService = ConfigService<AppConfig, true>;

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Tests and containers get their values from the real environment only.
      ignoreEnvFile: process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'production',
      load: [() => loadConfiguration(process.env)],
    }),
  ],
})
export class AppConfigModule {}
