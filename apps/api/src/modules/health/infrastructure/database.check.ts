import type { SupabaseClient } from '@supabase/supabase-js';
import type { DependencyCheck, DependencyStatus } from '../domain/health';

/** A one-row read of `store_settings`; `not_configured` until a Supabase project is set. */
export class DatabaseCheck implements DependencyCheck {
  readonly name = 'database';

  constructor(private readonly db: SupabaseClient | null) {}

  async check(): Promise<DependencyStatus> {
    if (!this.db) return 'not_configured';
    const { error } = await this.db.from('store_settings').select('id', { head: true }).limit(1);
    return error ? 'error' : 'ok';
  }
}
