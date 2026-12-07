import {
  overallStatus,
  type DependencyCheck,
  type DependencyStatus,
  type OverallStatus,
} from '../domain/health';

export interface HealthReport {
  status: OverallStatus;
  dependencies: Record<string, DependencyStatus>;
  timestamp: string;
}

const TIMEOUT_MS = 3_000;

export class GetHealthUseCase {
  constructor(
    private readonly checks: DependencyCheck[],
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<HealthReport> {
    const results = await Promise.all(
      this.checks.map(async (c) => [c.name, await withTimeout(c.check(), TIMEOUT_MS)] as const),
    );
    const dependencies = Object.fromEntries(results);
    return {
      status: overallStatus(Object.values(dependencies)),
      dependencies,
      timestamp: this.now().toISOString(),
    };
  }
}

/** A check that hangs or throws counts as `error`. */
async function withTimeout(
  check: Promise<DependencyStatus>,
  ms: number,
): Promise<DependencyStatus> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      check,
      new Promise<DependencyStatus>((resolve) => {
        timer = setTimeout(() => resolve('error'), ms);
      }),
    ]);
  } catch {
    return 'error';
  } finally {
    clearTimeout(timer);
  }
}
