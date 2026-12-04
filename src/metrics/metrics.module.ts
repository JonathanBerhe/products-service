import { Global, Module } from '@nestjs/common';
import { collectDefaultMetrics, Gauge, Registry } from 'prom-client';
import { APP_INFO } from '../common/app-info.js';
import { MetricsController } from './metrics.controller.js';
import { METRICS_REGISTRY } from './metrics.constants.js';

function createRegistry(): Registry {
  // One registry per application instance (not the prom-client global one), so several
  // instances in one process, as in the integration tests, never clash.
  const registry = new Registry();
  registry.setDefaultLabels({ service: APP_INFO.name });
  collectDefaultMetrics({ register: registry });

  const info = new Gauge({
    name: 'app_info',
    help: 'Build information. The value is always 1.',
    labelNames: ['version', 'node_version'],
    registers: [registry],
  });
  info.set({ version: APP_INFO.version, node_version: process.version }, 1);

  return registry;
}

@Global()
@Module({
  controllers: [MetricsController],
  providers: [{ provide: METRICS_REGISTRY, useFactory: createRegistry }],
  exports: [METRICS_REGISTRY],
})
export class MetricsModule {}
