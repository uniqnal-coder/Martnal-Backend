import type { BannerLinkType } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireDb, unwrap } from '../../../infrastructure/supabase/db';
import type { BannerInput, BannerRecord } from '../domain/banner';
import type { BannerRepository } from '../domain/ports';

const COLUMNS =
  'id, title, highlight, subtitle, cta_label, image_url, image_path, link_type, link_id, sort_order, is_active, starts_at, ends_at';

interface BannerRow {
  id: string;
  title: string;
  highlight: string | null;
  subtitle: string | null;
  cta_label: string;
  image_url: string | null;
  image_path: string | null;
  link_type: BannerLinkType;
  link_id: string | null;
  sort_order: number;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

const toRecord = (r: BannerRow): BannerRecord => ({
  id: r.id,
  title: r.title,
  highlight: r.highlight,
  subtitle: r.subtitle,
  ctaLabel: r.cta_label,
  imageUrl: r.image_url,
  imagePath: r.image_path,
  linkType: r.link_type,
  linkId: r.link_id,
  sortOrder: r.sort_order,
  isActive: r.is_active,
  startsAt: r.starts_at ? new Date(r.starts_at) : null,
  endsAt: r.ends_at ? new Date(r.ends_at) : null,
});

function toRow(p: Partial<BannerInput>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (p.title !== undefined) row.title = p.title;
  if (p.highlight !== undefined) row.highlight = p.highlight;
  if (p.subtitle !== undefined) row.subtitle = p.subtitle;
  if (p.ctaLabel !== undefined) row.cta_label = p.ctaLabel;
  if (p.linkType !== undefined) row.link_type = p.linkType;
  if (p.linkId !== undefined) row.link_id = p.linkId;
  if (p.sortOrder !== undefined) row.sort_order = p.sortOrder;
  if (p.isActive !== undefined) row.is_active = p.isActive;
  if (p.startsAt !== undefined) row.starts_at = p.startsAt?.toISOString() ?? null;
  if (p.endsAt !== undefined) row.ends_at = p.endsAt?.toISOString() ?? null;
  return row;
}

export class SupabaseBannerRepository implements BannerRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async all(): Promise<BannerRecord[]> {
    const rows = unwrap(
      await this.db.from('banners').select(COLUMNS).order('sort_order').order('created_at'),
      'the banners',
    ) as BannerRow[];
    return rows.map(toRecord);
  }

  async findById(id: string): Promise<BannerRecord | null> {
    const row = unwrap(
      await this.db.from('banners').select(COLUMNS).eq('id', id).maybeSingle(),
    ) as BannerRow | null;
    return row ? toRecord(row) : null;
  }

  async create(input: BannerInput): Promise<BannerRecord> {
    return toRecord(
      unwrap(
        await this.db.from('banners').insert(toRow(input)).select(COLUMNS).single(),
        'saving the banner',
      ) as BannerRow,
    );
  }

  async update(id: string, patch: Partial<BannerInput>): Promise<BannerRecord> {
    return toRecord(
      unwrap(
        await this.db.from('banners').update(toRow(patch)).eq('id', id).select(COLUMNS).single(),
        'saving the banner',
      ) as BannerRow,
    );
  }

  async setImage(id: string, image: { url: string; path: string } | null): Promise<BannerRecord> {
    return toRecord(
      unwrap(
        await this.db
          .from('banners')
          .update({ image_url: image?.url ?? null, image_path: image?.path ?? null })
          .eq('id', id)
          .select(COLUMNS)
          .single(),
        'saving the picture',
      ) as BannerRow,
    );
  }

  async delete(id: string): Promise<void> {
    unwrap(await this.db.from('banners').delete().eq('id', id), 'deleting the banner');
  }
}
