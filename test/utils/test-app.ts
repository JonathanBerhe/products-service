import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Sequelize } from 'sequelize-typescript';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/presentation/http/configure-app.js';

export interface TestApp {
  app: NestExpressApplication;
  /** HTTP server for supertest: `request(t.server)`. */
  server: App;
  sequelize: Sequelize;
  /** Empties the products table and resets its auto-increment counter. */
  reset(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Boots the real AppModule with the same HTTP setup as production (configureApp).
 * `env` overrides environment variables for this instance only, for example a low rate limit.
 */
export async function createTestApp(env: Record<string, string> = {}): Promise<TestApp> {
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      bufferLogs: true,
    });
    configureApp(app);
    await app.init();

    const sequelize = app.get(Sequelize);
    return {
      app,
      server: app.getHttpServer() as App,
      sequelize,
      reset: async () => {
        await sequelize.query('TRUNCATE TABLE products');
      },
      close: () => app.close(),
    };
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
