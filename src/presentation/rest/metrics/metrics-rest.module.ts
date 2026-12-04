import { Module } from '@nestjs/common';
import { MetricsController } from './metrics.controller.js';

/** Serves `GET /metrics`. The global MetricsModule in CoreModule provides the registry. */
@Module({ controllers: [MetricsController] })
export class MetricsRestModule {}
