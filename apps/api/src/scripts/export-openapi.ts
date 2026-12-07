import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { buildOpenApiDocument, configureApp } from '../bootstrap/configure-app';

/**
 * Writes openapi/martnal-api.json at the repo root. The Flutter app generates its typed
 * API client from this file. Run with `pnpm openapi` (Redis must be reachable).
 */
async function main(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  const doc = buildOpenApiDocument(app);
  const out = resolve(__dirname, '../../../../openapi/martnal-api.json');
  mkdirSync(resolve(out, '..'), { recursive: true });
  writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  await app.close();
  console.log(`OpenAPI written to ${out}`);
}

void main();
