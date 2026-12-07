import { roleSchema, type Role } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '../../../core/domain/domain-error';
import type { UserRoleRepository } from '../domain/ports';

const TTL_MS = 30_000;

interface Access {
  role: Role | null;
  suspendedUntil: Date | null;
  expires: number;
}

/**
 * Reads `profiles.role` and `suspended_until`, cached for 30 s so every request does not hit the
 * database (a role change or suspension takes effect within 30 s).
 */
export class SupabaseUserRoleRepository implements UserRoleRepository {
  private readonly cache = new Map<string, Access>();

  constructor(
    private readonly db: SupabaseClient | null,
    private readonly now: () => number = Date.now,
  ) {}

  async findRole(userId: string): Promise<Role | null> {
    return (await this.access(userId)).role;
  }

  async suspendedUntil(userId: string): Promise<Date | null> {
    return (await this.access(userId)).suspendedUntil;
  }

  private async access(userId: string): Promise<Access> {
    const hit = this.cache.get(userId);
    if (hit && hit.expires > this.now()) return hit;
    if (!this.db) throw DomainError.unavailable('The database is not configured');

    const { data, error } = await this.db
      .from('profiles')
      .select('role, suspended_until')
      .eq('id', userId)
      .maybeSingle<{ role: string; suspended_until: string | null }>();
    if (error) throw DomainError.unavailable('Could not load your account');

    const parsed = roleSchema.safeParse(data?.role);
    const access: Access = {
      role: parsed.success ? parsed.data : null,
      suspendedUntil: data?.suspended_until ? new Date(data.suspended_until) : null,
      expires: this.now() + TTL_MS,
    };
    this.cache.set(userId, access);
    return access;
  }
}
