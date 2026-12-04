import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './presentation/http/configure-app.js';
import { APP_INFO } from './shared/app-info.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    bodyParser: false,
  });
  const { port, host, env } = configureApp(app);

  await app.listen(port, host);
  new Logger('Bootstrap').log(
    `${APP_INFO.name} ${APP_INFO.version} listening on http://${host}:${port} (${env})`,
  );
}

await bootstrap();
