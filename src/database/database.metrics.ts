import { Inject, Injectable } from '@nestjs/common';
import { Gauge, type Registry } from 'prom-client';
import { Sequelize } from 'sequelize-typescript';
import { METRICS_REGISTRY } from '../metrics/metrics.constants.js';

/** The parts of the sequelize-pool Pool that the gauges read. */
interface PoolStats {
  size: number;
  available: number;
  using: number;
  waiting: number;
  maxSize: number;
}

const POOL_FIELDS = ['size', 'available', 'using', 'waiting', 'maxSize'] as const;

const isPoolStats = (value: unknown): value is PoolStats =>
  typeof value === 'object' &&
  value !== null &&
  POOL_FIELDS.every((field) => typeof Reflect.get(value, field) === 'number');

/** The pool is not part of the public Sequelize typings, so read it defensively. */
function readPool(sequelize: Sequelize): PoolStats | undefined {
  const pool: unknown = Reflect.get(sequelize.connectionManager, 'pool');
  return isPoolStats(pool) ? pool : undefined;
}

/**
 * Connection pool gauges, read at scrape time. A growing number of pending acquires means
 * requests queue for a connection: the pool is too small for the load, or queries are too slow.
 */
@Injectable()
export class DatabaseMetrics {
  readonly connections: Gauge<'state'>;
  readonly maxConnections: Gauge;
  readonly pendingAcquires: Gauge;

  constructor(@Inject(METRICS_REGISTRY) registry: Registry, sequelize: Sequelize) {
    this.connections = new Gauge({
      name: 'db_pool_connections',
      help: 'Connections in the Sequelize pool by state.',
      labelNames: ['state'],
      registers: [registry],
      collect() {
        const pool = readPool(sequelize);
        if (!pool) return;
        this.set({ state: 'in_use' }, pool.using);
        this.set({ state: 'idle' }, pool.available);
      },
    });
    this.maxConnections = new Gauge({
      name: 'db_pool_max_connections',
      help: 'Maximum size of the Sequelize pool.',
      registers: [registry],
      collect() {
        const pool = readPool(sequelize);
        if (pool) this.set(pool.maxSize);
      },
    });
    this.pendingAcquires = new Gauge({
      name: 'db_pool_pending_acquires',
      help: 'Requests waiting for a free connection.',
      registers: [registry],
      collect() {
        const pool = readPool(sequelize);
        if (pool) this.set(pool.waiting);
      },
    });
  }
}
