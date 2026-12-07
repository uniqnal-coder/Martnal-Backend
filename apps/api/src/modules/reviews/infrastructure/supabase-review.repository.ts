import type { Paged, ReviewStatus } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { paged, type PageRequest } from '../../../core/domain/paging';
import { requireDb, unwrap, unwrapRows } from '../../../infrastructure/supabase/db';
import type { Review, ReviewRepository } from '../domain/review';

const COLUMNS =
  'id, rating, comment, status, created_at, user_id, product_id, profiles (full_name), products (name)';

interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  created_at: string;
  user_id: string;
  product_id: string;
  profiles: { full_name: string } | null;
  products: { name: string } | null;
}

/** Public reviews show the first name and last initial only ("Ahmad A."). */
export function publicName(fullName: string | undefined): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Customer';
  const [first, ...rest] = parts;
  const last = rest.at(-1);
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first!;
}

const toReview = (r: ReviewRow, staff: boolean): Review => ({
  id: r.id,
  rating: r.rating,
  comment: r.comment,
  author: {
    id: r.user_id,
    fullName: staff ? (r.profiles?.full_name ?? '') : publicName(r.profiles?.full_name),
  },
  createdAt: new Date(r.created_at).toISOString(),
  ...(staff
    ? { status: r.status, product: { id: r.product_id, name: r.products?.name ?? '' } }
    : {}),
});

type RowsResult = { data: ReviewRow[] | null; error: { code?: string; message?: string } | null };

export class SupabaseReviewRepository implements ReviewRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async listPublished(productId: string, page: PageRequest): Promise<Paged<Review>> {
    const result = await this.db
      .from('reviews')
      .select(COLUMNS, { count: 'exact' })
      .eq('product_id', productId)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .order('id')
      .range(page.from, page.to);
    const rows = unwrapRows(result as unknown as RowsResult, 'the reviews');
    return paged(
      rows.map((r) => toReview(r, false)),
      result.count ?? rows.length,
      page,
    );
  }

  async listAll(status: ReviewStatus | undefined, page: PageRequest): Promise<Paged<Review>> {
    let query = this.db.from('reviews').select(COLUMNS, { count: 'exact' });
    if (status) query = query.eq('status', status);
    const result = await query
      .order('created_at', { ascending: false })
      .order('id')
      .range(page.from, page.to);
    const rows = unwrapRows(result as unknown as RowsResult, 'the reviews');
    return paged(
      rows.map((r) => toReview(r, true)),
      result.count ?? rows.length,
      page,
    );
  }

  async upsert(
    productId: string,
    userId: string,
    rating: number,
    comment: string | null,
  ): Promise<string> {
    const row = unwrap(
      await this.db
        .from('reviews')
        .upsert(
          { product_id: productId, user_id: userId, rating, comment, status: 'published' },
          { onConflict: 'product_id,user_id' },
        )
        .select('id')
        .single(),
      'saving the review',
    ) as { id: string };
    return row.id;
  }

  async findById(id: string): Promise<Review | null> {
    const row = unwrap(
      await this.db.from('reviews').select(COLUMNS).eq('id', id).maybeSingle(),
    ) as unknown as ReviewRow | null;
    return row ? toReview(row, true) : null;
  }

  async setStatus(id: string, status: ReviewStatus): Promise<void> {
    unwrap(await this.db.from('reviews').update({ status }).eq('id', id), 'updating the review');
  }

  async delete(id: string): Promise<void> {
    unwrap(await this.db.from('reviews').delete().eq('id', id), 'deleting the review');
  }

  async hasPurchased(userId: string, productId: string): Promise<boolean> {
    const ok = unwrap(await this.db.rpc('has_purchased', { p_user: userId, p_product: productId }));
    return ok === true;
  }
}
