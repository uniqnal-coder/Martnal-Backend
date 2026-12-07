/** Icon keys the app and the dashboard map to their own icon sets. */
export const CATEGORY_ICONS = [
  'engine',
  'brakes',
  'filters',
  'battery',
  'lights',
  'electrical',
  'suspension',
  'cooling',
  'belts',
  'oils',
  'tires',
  'body',
  'interior',
  'exhaust',
  'transmission',
  'other',
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

export const PRODUCT_SORTS = ['popular', 'newest', 'price_asc', 'price_desc', 'rating'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const ADMIN_PRODUCT_STATUSES = ['active', 'inactive', 'low_stock', 'out_of_stock'] as const;
export type AdminProductStatus = (typeof ADMIN_PRODUCT_STATUSES)[number];

export const BANNER_LINK_TYPES = ['none', 'category', 'product', 'offers'] as const;
export type BannerLinkType = (typeof BANNER_LINK_TYPES)[number];

export const REVIEW_STATUSES = ['published', 'hidden'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** A product counts as "new" for this long after it is created. */
export const NEW_PRODUCT_DAYS = 30;

/** Whole-percent discount, or null when the product is not on sale. */
export function discountPercent(price: number, compareAtPrice: number | null): number | null {
  if (compareAtPrice === null || compareAtPrice <= price || compareAtPrice <= 0) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}

/** Rounds money to cents without floating-point drift (0.1 + 0.2 → 0.3). */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** URL-safe slug: "Brake Disc (Front)" → "brake-disc-front". */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
