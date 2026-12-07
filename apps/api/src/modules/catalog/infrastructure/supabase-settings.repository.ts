import type { SupabaseClient } from '@supabase/supabase-js';
import { num, numOrNull, requireDb, unwrap } from '../../../infrastructure/supabase/db';
import type { SettingsRepository } from '../domain/ports';
import type { StoreSettings, StoreSettingsPatch } from '../domain/settings';

const COLUMNS =
  'currency, shipping_fee, free_shipping_threshold, delivery_min_days, delivery_max_days, support_phone, support_email';

interface SettingsRow {
  currency: string;
  shipping_fee: number | string;
  free_shipping_threshold: number | string | null;
  delivery_min_days: number;
  delivery_max_days: number;
  support_phone: string | null;
  support_email: string | null;
}

const toSettings = (r: SettingsRow): StoreSettings => ({
  currency: 'USD',
  shippingFee: num(r.shipping_fee),
  freeShippingThreshold: numOrNull(r.free_shipping_threshold),
  deliveryMinDays: r.delivery_min_days,
  deliveryMaxDays: r.delivery_max_days,
  supportPhone: r.support_phone,
  supportEmail: r.support_email,
});

const TTL_MS = 30_000;

/** One row, read on every cart: cached for 30 s (an admin change shows within 30 s). */
export class SupabaseSettingsRepository implements SettingsRepository {
  private cache: { value: StoreSettings; expires: number } | null = null;

  constructor(
    private readonly client: SupabaseClient | null,
    private readonly now: () => number = Date.now,
  ) {}

  async get(): Promise<StoreSettings> {
    if (this.cache && this.cache.expires > this.now()) return this.cache.value;
    const row = unwrap(
      await requireDb(this.client).from('store_settings').select(COLUMNS).eq('id', 1).single(),
      'the store settings',
    ) as SettingsRow;
    const value = toSettings(row);
    this.cache = { value, expires: this.now() + TTL_MS };
    return value;
  }

  async update(p: StoreSettingsPatch): Promise<StoreSettings> {
    const row: Record<string, unknown> = {};
    if (p.shippingFee !== undefined) row.shipping_fee = p.shippingFee;
    if (p.freeShippingThreshold !== undefined)
      row.free_shipping_threshold = p.freeShippingThreshold;
    if (p.deliveryMinDays !== undefined) row.delivery_min_days = p.deliveryMinDays;
    if (p.deliveryMaxDays !== undefined) row.delivery_max_days = p.deliveryMaxDays;
    if (p.supportPhone !== undefined) row.support_phone = p.supportPhone;
    if (p.supportEmail !== undefined) row.support_email = p.supportEmail;
    const saved = unwrap(
      await requireDb(this.client)
        .from('store_settings')
        .update(row)
        .eq('id', 1)
        .select(COLUMNS)
        .single(),
      'saving the settings',
    ) as SettingsRow;
    this.cache = null;
    return toSettings(saved);
  }
}
