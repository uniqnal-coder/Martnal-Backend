import { ConsoleLogger, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { buildOpenApiDocument, configureApp } from './bootstrap/configure-app';
import type { Env } from './config/env';

async function bootstrap(): Promise<void> {
  // Production logs are one JSON object per line (for the log collector), like the access log.
  const json =
    (process.env.LOG_FORMAT ?? (process.env.NODE_ENV === 'production' ? 'json' : 'text')) ===
    'json';
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ json, colors: !json }),
  });
  configureApp(app);
  SwaggerModule.setup('api/docs', app, buildOpenApiDocument(app));

  const port = app.get<ConfigService<Env, true>>(ConfigService).get('PORT', { infer: true });
  await app.listen(port);
  Logger.log(`API ready on http://localhost:${port}/api/v1 (docs: /api/docs)`, 'Bootstrap');
}

void bootstrap();
