import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import helmet from 'helmet';
import type { Env } from '../config/env';
import {
  jsonAccessLogger,
  requestContext,
  textAccessLogger,
} from '../core/observability/request-context';
import { ApiErrorFilter } from '../core/presentation/api-error.filter';

export const API_PREFIX = 'api/v1';

/** Everything main.ts, the e2e tests and the OpenAPI export share. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  // Behind Caddy / Docker: the client address is the one the proxy forwards (private hops trusted).
  (app.getHttpAdapter().getInstance() as { set(key: string, value: unknown): void }).set(
    'trust proxy',
    'loopback, linklocal, uniquelocal',
  );
  app.use(helmet());
  const nodeEnv = config.get('NODE_ENV', { infer: true });
  const format =
    config.get('LOG_FORMAT', { infer: true }) ??
    (nodeEnv === 'production' ? 'json' : nodeEnv === 'test' ? 'off' : 'text');
  app.use(
    requestContext(
      format === 'json' ? jsonAccessLogger : format === 'text' ? textAccessLogger : null,
    ),
  );
  app.enableCors({
    origin: config
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((o) => o.trim()),
    credentials: true,
  });
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new ApiErrorFilter());
  app.enableShutdownHooks();
}

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const doc = new DocumentBuilder()
    .setTitle('MartNal API')
    .setDescription(
      'Backend of the MartNal car spare parts store (app + admin dashboard). ' +
        'Errors are `{ code, message, details? }`. Contract: docs/API.md.',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, doc);
}
