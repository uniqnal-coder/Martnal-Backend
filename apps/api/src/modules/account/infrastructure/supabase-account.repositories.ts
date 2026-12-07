import type { Membership, Role } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '../../../core/domain/domain-error';
import { requireDb, unwrap, unwrapRows } from '../../../infrastructure/supabase/db';
import type {
  AccountDeleter,
  Address,
  AddressInput,
  AddressRepository,
  Profile,
  ProfilePatch,
  ProfileRepository,
  WishlistRepository,
} from '../domain/account';

export const PROFILE_COLUMNS =
  'id, email, full_name, phone, avatar_url, role, membership, suspended_until, created_at';

export interface ProfileRow {
  id: string;
  email: string | null;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  role: Role;
  membership: Membership;
  suspended_until: string | null;
  created_at: string;
}

export const toProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  email: r.email,
  fullName: r.full_name,
  phone: r.phone,
  avatarUrl: r.avatar_url,
  role: r.role,
  membership: r.membership,
  suspendedUntil: r.suspended_until ? new Date(r.suspended_until).toISOString() : null,
  createdAt: new Date(r.created_at).toISOString(),
});

export class SupabaseProfileRepository implements ProfileRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  async findById(id: string): Promise<Profile | null> {
    const row = unwrap(
      await requireDb(this.client)
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', id)
        .maybeSingle(),
      'your profile',
    ) as ProfileRow | null;
    return row ? toProfile(row) : null;
  }

  async update(id: string, patch: ProfilePatch): Promise<Profile> {
    const row: Record<string, unknown> = {};
    if (patch.fullName !== undefined) row.full_name = patch.fullName;
    if (patch.phone !== undefined) row.phone = patch.phone;
    return toProfile(
      unwrap(
        await requireDb(this.client)
          .from('profiles')
          .update(row)
          .eq('id', id)
          .select(PROFILE_COLUMNS)
          .single(),
        'saving your profile',
      ) as ProfileRow,
    );
  }
}

export const ADDRESS_COLUMNS =
  'id, label, recipient_name, phone, city, area, street, details, postal_code, is_default, created_at';

export interface AddressRow {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  city: string;
  area: string | null;
  street: string | null;
  details: string | null;
  postal_code: string | null;
  is_default: boolean;
  created_at: string;
}

export const toAddress = (r: AddressRow): Address => ({
  id: r.id,
  label: r.label,
  recipientName: r.recipient_name,
  phone: r.phone,
  city: r.city,
  area: r.area,
  street: r.street,
  details: r.details,
  postalCode: r.postal_code,
  isDefault: r.is_default,
  createdAt: new Date(r.created_at).toISOString(),
});

function addressRow(p: Partial<AddressInput>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (p.label !== undefined) row.label = p.label;
  if (p.recipientName !== undefined) row.recipient_name = p.recipientName;
  if (p.phone !== undefined) row.phone = p.phone;
  if (p.city !== undefined) row.city = p.city;
  if (p.area !== undefined) row.area = p.area;
  if (p.street !== undefined) row.street = p.street;
  if (p.details !== undefined) row.details = p.details;
  if (p.postalCode !== undefined) row.postal_code = p.postalCode;
  if (p.isDefault !== undefined) row.is_default = p.isDefault;
  return row;
}

export class SupabaseAddressRepository implements AddressRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async list(userId: string): Promise<Address[]> {
    const rows = unwrapRows<AddressRow>(
      await this.db
        .from('addresses')
        .select(ADDRESS_COLUMNS)
        .eq('user_id', userId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false }),
      'your addresses',
    );
    return rows.map(toAddress);
  }

  async findById(userId: string, id: string): Promise<Address | null> {
    const row = unwrap(
      await this.db
        .from('addresses')
        .select(ADDRESS_COLUMNS)
        .eq('user_id', userId)
        .eq('id', id)
        .maybeSingle(),
    ) as AddressRow | null;
    return row ? toAddress(row) : null;
  }

  async count(userId: string): Promise<number> {
    const result = await this.db
      .from('addresses')
      .select('id', { head: true, count: 'exact' })
      .eq('user_id', userId);
    unwrap(result);
    return result.count ?? 0;
  }

  async create(userId: string, input: AddressInput): Promise<Address> {
    return toAddress(
      unwrap(
        await this.db
          .from('addresses')
          .insert({ ...addressRow(input), user_id: userId })
          .select(ADDRESS_COLUMNS)
          .single(),
        'saving the address',
      ) as AddressRow,
    );
  }

  async update(userId: string, id: string, patch: Partial<AddressInput>): Promise<Address> {
    return toAddress(
      unwrap(
        await this.db
          .from('addresses')
          .update(addressRow(patch))
          .eq('user_id', userId)
          .eq('id', id)
          .select(ADDRESS_COLUMNS)
          .single(),
        'saving the address',
      ) as AddressRow,
    );
  }

  async makeDefault(userId: string, id: string): Promise<void> {
    // Two steps because of the one-default-per-person unique index.
    unwrap(
      await this.db
        .from('addresses')
        .update({ is_default: false })
        .eq('user_id', userId)
        .eq('is_default', true)
        .neq('id', id),
    );
    unwrap(
      await this.db
        .from('addresses')
        .update({ is_default: true })
        .eq('user_id', userId)
        .eq('id', id),
    );
  }

  async delete(userId: string, id: string): Promise<void> {
    unwrap(
      await this.db.from('addresses').delete().eq('user_id', userId).eq('id', id),
      'deleting the address',
    );
  }
}

export class SupabaseWishlistRepository implements WishlistRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  async productIds(userId: string): Promise<string[]> {
    const rows = unwrapRows<{ product_id: string }>(
      await requireDb(this.client)
        .from('wishlist_items')
        .select('product_id')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(500),
      'your wishlist',
    );
    return rows.map((r) => r.product_id);
  }

  async add(userId: string, productId: string): Promise<void> {
    unwrap(
      await requireDb(this.client)
        .from('wishlist_items')
        .upsert(
          { user_id: userId, product_id: productId },
          { onConflict: 'user_id,product_id', ignoreDuplicates: true },
        ),
      'saving to your wishlist',
    );
  }

  async remove(userId: string, productId: string): Promise<void> {
    unwrap(
      await requireDb(this.client)
        .from('wishlist_items')
        .delete()
        .eq('user_id', userId)
        .eq('product_id', productId),
    );
  }
}

export class SupabaseAccountDeleter implements AccountDeleter {
  constructor(private readonly client: SupabaseClient | null) {}

  async delete(userId: string): Promise<void> {
    const { error } = await requireDb(this.client).auth.admin.deleteUser(userId);
    if (error) throw DomainError.unavailable('Could not delete the account, try again');
  }
}
