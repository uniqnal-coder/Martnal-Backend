import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { GetHealthUseCase } from './application/get-health.use-case';
import { DEPENDENCY_CHECKS, type DependencyCheck } from './domain/health';
import { DatabaseCheck } from './infrastructure/database.check';
import { HealthController } from './presentation/health.controller';
import { MetricsController } from './presentation/metrics.controller';

@Module({
  controllers: [HealthController, MetricsController],
  providers: [
    {
      provide: DEPENDENCY_CHECKS,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): DependencyCheck[] => [new DatabaseCheck(db)],
    },
    {
      provide: GetHealthUseCase,
      inject: [DEPENDENCY_CHECKS],
      useFactory: (checks: DependencyCheck[]) => new GetHealthUseCase(checks),
    },
  ],
})
export class HealthModule {}
