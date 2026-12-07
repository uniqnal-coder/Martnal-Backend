export type DependencyStatus = 'ok' | 'error' | 'not_configured';
export type OverallStatus = 'ok' | 'degraded' | 'error';

/** One thing the API depends on (the database, ...). */
export interface DependencyCheck {
  readonly name: string;
  check(): Promise<DependencyStatus>;
}
export const DEPENDENCY_CHECKS = Symbol('DEPENDENCY_CHECKS');

/** ok: all good · degraded: something is not configured yet · error: something is down. */
export function overallStatus(statuses: DependencyStatus[]): OverallStatus {
  if (statuses.includes('error')) return 'error';
  if (statuses.includes('not_configured')) return 'degraded';
  return 'ok';
}
