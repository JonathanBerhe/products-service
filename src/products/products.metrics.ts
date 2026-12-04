import { Inject, Injectable } from '@nestjs/common';
import { Counter, type Registry } from 'prom-client';
import { METRICS_REGISTRY } from '../metrics/metrics.constants.js';

export type StockOperation = 'set' | 'adjust';
export type StockOutcome = 'applied' | 'insufficient_stock' | 'limit_exceeded';

/** Business metrics of the products domain, next to the technical HTTP and runtime metrics. */
@Injectable()
export class ProductsMetrics {
  private readonly created: Counter;
  private readonly deleted: Counter;
  private readonly stockChanges: Counter<'operation' | 'outcome'>;

  constructor(@Inject(METRICS_REGISTRY) registry: Registry) {
    this.created = new Counter({
      name: 'products_created_total',
      help: 'Products created.',
      registers: [registry],
    });
    this.deleted = new Counter({
      name: 'products_deleted_total',
      help: 'Products deleted.',
      registers: [registry],
    });
    this.stockChanges = new Counter({
      name: 'product_stock_changes_total',
      help: 'Stock update requests by operation (set, adjust) and outcome.',
      labelNames: ['operation', 'outcome'],
      registers: [registry],
    });
  }

  recordCreated(): void {
    this.created.inc();
  }

  recordDeleted(): void {
    this.deleted.inc();
  }

  recordStockChange(operation: StockOperation, outcome: StockOutcome): void {
    this.stockChanges.inc({ operation, outcome });
  }
}
