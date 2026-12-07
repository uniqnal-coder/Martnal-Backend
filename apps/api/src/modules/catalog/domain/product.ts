import {
  discountPercent,
  NEW_PRODUCT_DAYS,
  type AdminProductStatus,
  type ProductSort,
} from '@martnal/shared';

/** A product as stored. */
export interface ProductRecord {
  id: string;
  slug: string;
  sku: string;
  name: string;
  brand: string | null;
  categoryId: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  lowStockThreshold: number;
  features: string[];
  compatibleWith: string[];
  isActive: boolean;
  isFeatured: boolean;
  imageUrl: string | null;
  rating: number;
  ratingCount: number;
  soldCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductImage {
  id: string;
  url: string;
  path: string;
  sortOrder: number;
}

/** The card shown in lists (see docs/API.md ProductSummary). */
export interface ProductSummary {
  id: string;
  slug: string;
  sku: string;
  name: string;
  brand: string | null;
  categoryId: string;
  price: number;
  compareAtPrice: number | null;
  discountPercent: number | null;
  currency: 'USD';
  imageUrl: string | null;
  rating: number;
  ratingCount: number;
  stock: number;
  inStock: boolean;
  isFeatured: boolean;
  isNew: boolean;
  isActive: boolean;
  isFavorite: boolean;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  images: { id: string; url: string; sortOrder: number }[];
  features: string[];
  compatibleWith: string[];
  category: { id: string; name: string; slug: string };
  lowStockThreshold: number;
  createdAt: string;
  updatedAt: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function toSummary(p: ProductRecord, isFavorite: boolean, now: Date): ProductSummary {
  return {
    id: p.id,
    slug: p.slug,
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    categoryId: p.categoryId,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    discountPercent: discountPercent(p.price, p.compareAtPrice),
    currency: 'USD',
    imageUrl: p.imageUrl,
    rating: p.rating,
    ratingCount: p.ratingCount,
    stock: p.stock,
    inStock: p.isActive && p.stock > 0,
    isFeatured: p.isFeatured,
    isNew: now.getTime() - p.createdAt.getTime() < NEW_PRODUCT_DAYS * DAY_MS,
    isActive: p.isActive,
    isFavorite,
  };
}

export function toDetail(
  p: ProductRecord,
  images: ProductImage[],
  category: { id: string; name: string; slug: string },
  isFavorite: boolean,
  now: Date,
): ProductDetail {
  return {
    ...toSummary(p, isFavorite, now),
    description: p.description,
    images: images.map(({ id, url, sortOrder }) => ({ id, url, sortOrder })),
    features: p.features,
    compatibleWith: p.compatibleWith,
    category,
    lowStockThreshold: p.lowStockThreshold,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

export interface ProductFilter {
  q?: string;
  categoryIds?: string[];
  sort: ProductSort;
  minPrice?: number;
  maxPrice?: number;
  onSale?: boolean;
  featured?: boolean;
  /** Storefront lists only show active products. */
  activeOnly: boolean;
  /** Admin filter. */
  status?: AdminProductStatus;
  /** Biggest discount first (special offers). */
  byDiscount?: boolean;
}

/** Fields an admin sets on a product. */
export interface ProductInput {
  name: string;
  sku: string;
  slug: string;
  categoryId: string;
  price: number;
  compareAtPrice: number | null;
  stock: number;
  brand: string | null;
  description: string;
  features: string[];
  compatibleWith: string[];
  isActive: boolean;
  isFeatured: boolean;
  lowStockThreshold: number;
}

export type ProductPatch = Partial<ProductInput>;

/** Business rules every saved product must meet. Returns the problems found. */
export function productProblems(p: Pick<ProductInput, 'price' | 'compareAtPrice'>): string[] {
  const problems: string[] = [];
  if (p.compareAtPrice !== null && p.compareAtPrice <= p.price) {
    problems.push('The "was" price must be higher than the price (or empty)');
  }
  return problems;
}

/** Cleans list fields: trimmed, no blanks, no duplicates. */
export function cleanList(values: string[] | undefined, max: number): string[] {
  const out: string[] = [];
  for (const v of values ?? []) {
    const t = v.trim();
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out.slice(0, max);
}
