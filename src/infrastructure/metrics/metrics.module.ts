import { Global, Module } from '@nestjs/common';
import { collectDefaultMetrics, Gauge, Registry } from 'prom-client';
import { APP_INFO } from '../../shared/app-info.js';
import { METRICS_REGISTRY } from '../../shared/metrics/metrics.constants.js';

/**
 * One registry per app instance, not the prom-client global one, so that several apps in one
 * process (the integration tests) do not clash.
 */
function createRegistry(): Registry {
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
  providers: [{ provide: METRICS_REGISTRY, useFactory: createRegistry }],
  exports: [METRICS_REGISTRY],
})
export class MetricsModule {}
