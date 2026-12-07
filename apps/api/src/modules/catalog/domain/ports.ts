import type { Paged } from '@martnal/shared';
import type { PageRequest } from '../../../core/domain/paging';
import type { BannerInput, BannerRecord } from './banner';
import type { CategoryInput, CategoryRecord } from './category';
import type {
  ProductFilter,
  ProductImage,
  ProductInput,
  ProductPatch,
  ProductRecord,
} from './product';
import type { StoreSettings, StoreSettingsPatch } from './settings';

export interface ProductRepository {
  list(filter: ProductFilter, page: PageRequest): Promise<Paged<ProductRecord>>;
  findById(id: string): Promise<ProductRecord | null>;
  findBySlug(slug: string): Promise<ProductRecord | null>;
  findManyByIds(ids: string[]): Promise<ProductRecord[]>;
  images(productId: string): Promise<ProductImage[]>;
  /** Which of these products the person has in their wishlist. */
  favoriteIds(userId: string, productIds: string[]): Promise<Set<string>>;
  slugTaken(slug: string, exceptId?: string): Promise<boolean>;
  create(input: ProductInput): Promise<ProductRecord>;
  update(id: string, patch: ProductPatch): Promise<ProductRecord>;
  hasOrders(id: string): Promise<boolean>;
  delete(id: string): Promise<void>;
  addImage(productId: string, image: { url: string; path: string }): Promise<void>;
  removeImage(productId: string, imageId: string): Promise<ProductImage | null>;
  reorderImages(productId: string, imageIds: string[]): Promise<void>;
}
export const PRODUCT_REPOSITORY = Symbol('PRODUCT_REPOSITORY');

export interface CategoryRepository {
  all(includeInactive: boolean): Promise<CategoryRecord[]>;
  /** Active products per category id. */
  productCounts(): Promise<Map<string, number>>;
  findById(id: string): Promise<CategoryRecord | null>;
  slugTaken(slug: string, exceptId?: string): Promise<boolean>;
  create(input: CategoryInput): Promise<CategoryRecord>;
  update(id: string, patch: Partial<CategoryInput>): Promise<CategoryRecord>;
  setImage(id: string, image: { url: string; path: string } | null): Promise<CategoryRecord>;
  hasProducts(id: string): Promise<boolean>;
  delete(id: string): Promise<void>;
}
export const CATEGORY_REPOSITORY = Symbol('CATEGORY_REPOSITORY');

export interface BannerRepository {
  all(): Promise<BannerRecord[]>;
  findById(id: string): Promise<BannerRecord | null>;
  create(input: BannerInput): Promise<BannerRecord>;
  update(id: string, patch: Partial<BannerInput>): Promise<BannerRecord>;
  setImage(id: string, image: { url: string; path: string } | null): Promise<BannerRecord>;
  delete(id: string): Promise<void>;
}
export const BANNER_REPOSITORY = Symbol('BANNER_REPOSITORY');

export interface SettingsRepository {
  get(): Promise<StoreSettings>;
  update(patch: StoreSettingsPatch): Promise<StoreSettings>;
}
export const SETTINGS_REPOSITORY = Symbol('SETTINGS_REPOSITORY');

/** Clock port so time-based rules ("new", live banners) are testable. */
export type Clock = () => Date;
export const CLOCK = Symbol('CLOCK');
