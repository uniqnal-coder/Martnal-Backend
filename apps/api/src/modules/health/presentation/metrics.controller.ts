import { Controller, Get, Header, Headers } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import type { Env } from '../../../config/env';
import { DomainError } from '../../../core/domain/domain-error';
import { metrics } from '../../../core/observability/metrics';
import { Public } from '../../auth/presentation/decorators/public.decorator';

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Prometheus scrape endpoint; off unless METRICS_TOKEN is set (send it as a bearer token). */
@ApiExcludeController()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Get()
  @Public()
  @Header('content-type', 'text/plain; version=0.0.4')
  @Header('cache-control', 'no-store')
  scrape(@Headers('authorization') authorization?: string): string {
    const token = this.config.get('METRICS_TOKEN', { infer: true });
    if (!token) throw DomainError.notFound('Not found');
    if (!same(authorization ?? '', `Bearer ${token}`))
      throw DomainError.unauthenticated('Metrics need the token');
    return metrics.render();
  }
}
