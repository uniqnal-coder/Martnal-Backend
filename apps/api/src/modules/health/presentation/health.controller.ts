import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../../auth/presentation/decorators/public.decorator';
import { GetHealthUseCase, type HealthReport } from '../application/get-health.use-case';

class HealthResponse {
  @ApiProperty({ enum: ['ok', 'degraded', 'error'] }) status!: string;
  @ApiProperty({
    example: { database: 'ok' },
    additionalProperties: { type: 'string', enum: ['ok', 'error', 'not_configured'] },
  })
  dependencies!: Record<string, string>;
  @ApiProperty({ format: 'date-time' }) timestamp!: string;
}

@ApiTags('health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly getHealth: GetHealthUseCase) {}

  /** Status of the API and its dependencies. 503 when something is down. */
  @Get()
  @Public()
  @ApiOkResponse({ type: HealthResponse })
  @ApiServiceUnavailableResponse({ type: HealthResponse })
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthReport> {
    const report = await this.getHealth.execute();
    if (report.status === 'error') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
