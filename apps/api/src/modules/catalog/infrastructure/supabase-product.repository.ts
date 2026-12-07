import type { Paged } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { paged, type PageRequest } from '../../../core/domain/paging';
import {
  num,
  numOrNull,
  requireDb,
  searchTerm,
  unwrap,
  unwrapRows,
} from '../../../infrastructure/supabase/db';
import type { ProductRepository } from '../domain/ports';
import type {
  ProductFilter,
  ProductImage,
  ProductInput,
  ProductPatch,
  ProductRecord,
} from '../domain/product';

export const PRODUCT_COLUMNS =
  'id, category_id, sku, slug, name, brand, description, price, compare_at_price, stock, ' +
  'low_stock_threshold, features, compatible_with, is_active, is_featured, primary_image_url, ' +
  'rating_avg, rating_count, sold_count, created_at, updated_at';

export interface ProductRow {
  id: string;
  category_id: string;
  sku: string;
  slug: string;
  name: string;
  brand: string | null;
  description: string;
  price: number | string;
  compare_at_price: number | string | null;
  stock: number;
  low_stock_threshold: number;
  features: string[];
  compatible_with: string[];
  is_active: boolean;
  is_featured: boolean;
  primary_image_url: string | null;
  rating_avg: number | string;
  rating_count: number;
  sold_count: number;
  created_at: string;
  updated_at: string;
}

export function toProductRecord(r: ProductRow): ProductRecord {
  return {
    id: r.id,
    categoryId: r.category_id,
    sku: r.sku,
    slug: r.slug,
    name: r.name,
    brand: r.brand,
    description: r.description,
    price: num(r.price),
    compareAtPrice: numOrNull(r.compare_at_price),
    stock: r.stock,
    lowStockThreshold: r.low_stock_threshold,
    features: r.features ?? [],
    compatibleWith: r.compatible_with ?? [],
    isActive: r.is_active,
    isFeatured: r.is_featured,
    imageUrl: r.primary_image_url,
    rating: num(r.rating_avg),
    ratingCount: r.rating_count,
    soldCount: r.sold_count,
    createdAt: new Date(r.created_at),
    updatedAt: new Date(r.updated_at),
  };
}

function toRow(p: ProductPatch): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (p.name !== undefined) row.name = p.name;
  if (p.sku !== undefined) row.sku = p.sku;
  if (p.slug !== undefined) row.slug = p.slug;
  if (p.categoryId !== undefined) row.category_id = p.categoryId;
  if (p.price !== undefined) row.price = p.price;
  if (p.compareAtPrice !== undefined) row.compare_at_price = p.compareAtPrice;
  if (p.stock !== undefined) row.stock = p.stock;
  if (p.brand !== undefined) row.brand = p.brand;
  if (p.description !== undefined) row.description = p.description;
  if (p.features !== undefined) row.features = p.features;
  if (p.compatibleWith !== undefined) row.compatible_with = p.compatibleWith;
  if (p.isActive !== undefined) row.is_active = p.isActive;
  if (p.isFeatured !== undefined) row.is_featured = p.isFeatured;
  if (p.lowStockThreshold !== undefined) row.low_stock_threshold = p.lowStockThreshold;
  return row;
}

export class SupabaseProductRepository implements ProductRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async list(f: ProductFilter, page: PageRequest): Promise<Paged<ProductRecord>> {
    let query = this.db.from('products').select(PRODUCT_COLUMNS, { count: 'exact' });
    if (f.activeOnly) query = query.eq('is_active', true);
    if (f.categoryIds) query = query.in('category_id', f.categoryIds);
    const q = searchTerm(f.q);
    if (q) query = query.or(`name.ilike.%${q}%,sku.ilike.%${q}%,brand.ilike.%${q}%`);
    if (f.minPrice !== undefined) query = query.gte('price', f.minPrice);
    if (f.maxPrice !== undefined) query = query.lte('price', f.maxPrice);
    if (f.onSale) query = query.gt('discount_percent', 0);
    if (f.featured) query = query.eq('is_featured', true);
    switch (f.status) {
      case 'active':
        query = query.eq('is_active', true);
        break;
      case 'inactive':
        query = query.eq('is_active', false);
        break;
      case 'low_stock':
        query = query.eq('stock_state', 'low');
        break;
      case 'out_of_stock':
        query = query.eq('stock_state', 'out');
        break;
    }
    if (f.byDiscount) query = query.order('discount_percent', { ascending: false });
    switch (f.sort) {
      case 'newest':
        query = query.order('created_at', { ascending: false });
        break;
      case 'price_asc':
        query = query.order('price', { ascending: true });
        break;
      case 'price_desc':
        query = query.order('price', { ascending: false });
        break;
      case 'rating':
        query = query
          .order('rating_avg', { ascending: false })
          .order('rating_count', { ascending: false });
        break;
      case 'popular':
        query = query
          .order('sold_count', { ascending: false })
          .order('rating_count', { ascending: false });
        break;
    }
    const result = await query.order('id').range(page.from, page.to);
    const rows = unwrap(result, 'the product list') as unknown as ProductRow[];
    return paged(rows.map(toProductRecord), result.count ?? rows.length, page);
  }

  async findById(id: string): Promise<ProductRecord | null> {
    const row = unwrap(
      await this.db.from('products').select(PRODUCT_COLUMNS).eq('id', id).maybeSingle(),
    ) as unknown as ProductRow | null;
    return row ? toProductRecord(row) : null;
  }

  async findBySlug(slug: string): Promise<ProductRecord | null> {
    const row = unwrap(
      await this.db.from('products').select(PRODUCT_COLUMNS).eq('slug', slug).maybeSingle(),
    ) as unknown as ProductRow | null;
    return row ? toProductRecord(row) : null;
  }

  async findManyByIds(ids: string[]): Promise<ProductRecord[]> {
    if (ids.length === 0) return [];
    const rows = unwrap(
      await this.db.from('products').select(PRODUCT_COLUMNS).in('id', ids),
    ) as unknown as ProductRow[];
    return rows.map(toProductRecord);
  }

  async images(productId: string): Promise<ProductImage[]> {
    const rows = unwrapRows(
      await this.db
        .from('product_images')
        .select('id, url, path, sort_order')
        .eq('product_id', productId)
        .order('sort_order')
        .order('created_at'),
    );
    return rows.map((r) => ({ id: r.id, url: r.url, path: r.path, sortOrder: r.sort_order }));
  }

  async favoriteIds(userId: string, productIds: string[]): Promise<Set<string>> {
    if (productIds.length === 0) return new Set();
    const rows = unwrapRows(
      await this.db
        .from('wishlist_items')
        .select('product_id')
        .eq('user_id', userId)
        .in('product_id', productIds),
    );
    return new Set(rows.map((r) => r.product_id as string));
  }

  async slugTaken(slug: string, exceptId?: string): Promise<boolean> {
    let query = this.db
      .from('products')
      .select('id', { head: true, count: 'exact' })
      .eq('slug', slug);
    if (exceptId) query = query.neq('id', exceptId);
    const result = await query;
    unwrap(result);
    return (result.count ?? 0) > 0;
  }

  async create(input: ProductInput): Promise<ProductRecord> {
    const row = unwrap(
      await this.db.from('products').insert(toRow(input)).select(PRODUCT_COLUMNS).single(),
      'saving the product',
    ) as unknown as ProductRow;
    return toProductRecord(row);
  }

  async update(id: string, patch: ProductPatch): Promise<ProductRecord> {
    const row = unwrap(
      await this.db
        .from('products')
        .update(toRow(patch))
        .eq('id', id)
        .select(PRODUCT_COLUMNS)
        .single(),
      'saving the product',
    ) as unknown as ProductRow;
    return toProductRecord(row);
  }

  async hasOrders(id: string): Promise<boolean> {
    const result = await this.db
      .from('order_items')
      .select('id', { head: true, count: 'exact' })
      .eq('product_id', id);
    unwrap(result);
    return (result.count ?? 0) > 0;
  }

  async delete(id: string): Promise<void> {
    unwrap(await this.db.from('products').delete().eq('id', id), 'deleting the product');
  }

  async addImage(productId: string, image: { url: string; path: string }): Promise<void> {
    const last = unwrapRows(
      await this.db
        .from('product_images')
        .select('sort_order')
        .eq('product_id', productId)
        .order('sort_order', { ascending: false })
        .limit(1),
    );
    const sortOrder = last.length ? (last[0]!.sort_order as number) + 1 : 0;
    unwrap(
      await this.db
        .from('product_images')
        .insert({ product_id: productId, url: image.url, path: image.path, sort_order: sortOrder }),
      'saving the picture',
    );
  }

  async removeImage(productId: string, imageId: string): Promise<ProductImage | null> {
    const rows = unwrapRows(
      await this.db
        .from('product_images')
        .delete()
        .eq('id', imageId)
        .eq('product_id', productId)
        .select('id, url, path, sort_order'),
    );
    const r = rows[0];
    return r ? { id: r.id, url: r.url, path: r.path, sortOrder: r.sort_order } : null;
  }

  async reorderImages(productId: string, imageIds: string[]): Promise<void> {
    for (const [index, id] of imageIds.entries()) {
      unwrap(
        await this.db
          .from('product_images')
          .update({ sort_order: index })
          .eq('id', id)
          .eq('product_id', productId),
        'ordering the pictures',
      );
    }
  }
}
