import type { CategoryIcon } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireDb, unwrap, unwrapRows } from '../../../infrastructure/supabase/db';
import type { CategoryInput, CategoryRecord } from '../domain/category';
import type { CategoryRepository } from '../domain/ports';

const COLUMNS =
  'id, parent_id, slug, name, description, icon, image_url, image_path, sort_order, is_active';

interface CategoryRow {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  description: string | null;
  icon: CategoryIcon;
  image_url: string | null;
  image_path: string | null;
  sort_order: number;
  is_active: boolean;
}

const toRecord = (r: CategoryRow): CategoryRecord => ({
  id: r.id,
  parentId: r.parent_id,
  slug: r.slug,
  name: r.name,
  description: r.description,
  icon: r.icon,
  imageUrl: r.image_url,
  imagePath: r.image_path,
  sortOrder: r.sort_order,
  isActive: r.is_active,
});

function toRow(p: Partial<CategoryInput>): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (p.name !== undefined) row.name = p.name;
  if (p.slug !== undefined) row.slug = p.slug;
  if (p.description !== undefined) row.description = p.description;
  if (p.icon !== undefined) row.icon = p.icon;
  if (p.parentId !== undefined) row.parent_id = p.parentId;
  if (p.sortOrder !== undefined) row.sort_order = p.sortOrder;
  if (p.isActive !== undefined) row.is_active = p.isActive;
  return row;
}

export class SupabaseCategoryRepository implements CategoryRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async all(includeInactive: boolean): Promise<CategoryRecord[]> {
    let query = this.db.from('categories').select(COLUMNS);
    if (!includeInactive) query = query.eq('is_active', true);
    const rows = unwrap(
      await query.order('sort_order').order('name'),
      'the categories',
    ) as CategoryRow[];
    return rows.map(toRecord);
  }

  async productCounts(): Promise<Map<string, number>> {
    const rows = unwrapRows(
      await this.db.from('category_product_counts').select('category_id, product_count'),
    );
    return new Map(rows.map((r) => [r.category_id as string, Number(r.product_count)]));
  }

  async findById(id: string): Promise<CategoryRecord | null> {
    const row = unwrap(
      await this.db.from('categories').select(COLUMNS).eq('id', id).maybeSingle(),
    ) as CategoryRow | null;
    return row ? toRecord(row) : null;
  }

  async slugTaken(slug: string, exceptId?: string): Promise<boolean> {
    let query = this.db
      .from('categories')
      .select('id', { head: true, count: 'exact' })
      .eq('slug', slug);
    if (exceptId) query = query.neq('id', exceptId);
    const result = await query;
    unwrap(result);
    return (result.count ?? 0) > 0;
  }

  async create(input: CategoryInput): Promise<CategoryRecord> {
    return toRecord(
      unwrap(
        await this.db.from('categories').insert(toRow(input)).select(COLUMNS).single(),
        'saving the category',
      ) as CategoryRow,
    );
  }

  async update(id: string, patch: Partial<CategoryInput>): Promise<CategoryRecord> {
    return toRecord(
      unwrap(
        await this.db.from('categories').update(toRow(patch)).eq('id', id).select(COLUMNS).single(),
        'saving the category',
      ) as CategoryRow,
    );
  }

  async setImage(id: string, image: { url: string; path: string } | null): Promise<CategoryRecord> {
    return toRecord(
      unwrap(
        await this.db
          .from('categories')
          .update({ image_url: image?.url ?? null, image_path: image?.path ?? null })
          .eq('id', id)
          .select(COLUMNS)
          .single(),
        'saving the picture',
      ) as CategoryRow,
    );
  }

  async hasProducts(id: string): Promise<boolean> {
    const result = await this.db
      .from('products')
      .select('id', { head: true, count: 'exact' })
      .eq('category_id', id);
    unwrap(result);
    return (result.count ?? 0) > 0;
  }

  async delete(id: string): Promise<void> {
    unwrap(await this.db.from('categories').delete().eq('id', id), 'deleting the category');
  }
}
