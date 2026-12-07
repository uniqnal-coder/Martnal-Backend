import type { Paged, ProductSort } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { pageRequest } from '../../../core/domain/paging';
import { isLive, toBanner, type Banner } from '../domain/banner';
import { buildCategoryTree, withDescendants, type Category } from '../domain/category';
import type {
  BannerRepository,
  CategoryRepository,
  Clock,
  ProductRepository,
  SettingsRepository,
} from '../domain/ports';
import { toDetail, type ProductDetail, type ProductSummary } from '../domain/product';
import type { StoreSettings } from '../domain/settings';
import { isUuid, ProductViews } from './product-views';

export interface HomeFeed {
  banners: Banner[];
  categories: Category[];
  featured: ProductSummary[];
  specialOffers: ProductSummary[];
  newArrivals: ProductSummary[];
}

export interface ProductQuery {
  q?: string;
  category?: string;
  sort?: ProductSort;
  minPrice?: number;
  maxPrice?: number;
  onSale?: boolean;
  featured?: boolean;
  page?: number;
  limit?: number;
}

const HOME_LIST = 10;

/** What shoppers browse: home feed, categories, products, store settings. */
export class CatalogUseCases {
  private readonly views: ProductViews;

  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
    private readonly banners: BannerRepository,
    private readonly settings: SettingsRepository,
    private readonly clock: Clock,
  ) {
    this.views = new ProductViews(products, clock);
  }

  async home(userId?: string): Promise<HomeFeed> {
    const first = pageRequest(1, HOME_LIST);
    const [banners, categories, featured, offers, newest] = await Promise.all([
      this.banners.all(),
      this.categoryTree(false),
      this.products.list({ sort: 'popular', featured: true, activeOnly: true }, first),
      this.products.list(
        { sort: 'popular', onSale: true, byDiscount: true, activeOnly: true },
        first,
      ),
      this.products.list({ sort: 'newest', activeOnly: true }, first),
    ]);
    const now = this.clock();
    const all = [...featured.items, ...offers.items, ...newest.items];
    const summaries = await this.views.summaries(all, userId);
    const byId = new Map(summaries.map((s) => [s.id, s]));
    const pick = (ids: { id: string }[]) => ids.map((r) => byId.get(r.id)!).filter(Boolean);
    return {
      banners: banners
        .filter((b) => isLive(b, now))
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(toBanner),
      categories,
      featured: pick(featured.items),
      specialOffers: pick(offers.items),
      newArrivals: pick(newest.items),
    };
  }

  categoryTree(includeInactive: boolean): Promise<Category[]> {
    return Promise.all([
      this.categories.all(includeInactive),
      this.categories.productCounts(),
    ]).then(([rows, counts]) => buildCategoryTree(rows, counts));
  }

  async category(idOrSlug: string): Promise<Category> {
    const tree = await this.categoryTree(false);
    for (const top of tree) {
      if (top.id === idOrSlug || top.slug === idOrSlug) return top;
      const child = top.children.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
      if (child) return child;
    }
    throw DomainError.notFound('Category not found');
  }

  async listProducts(query: ProductQuery, userId?: string): Promise<Paged<ProductSummary>> {
    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw DomainError.invalid('The minimum price is above the maximum');
    }
    const categoryIds = query.category ? await this.categoryIds(query.category, false) : undefined;
    const page = await this.products.list(
      {
        q: query.q,
        categoryIds,
        sort: query.sort ?? 'popular',
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
        onSale: query.onSale,
        featured: query.featured,
        activeOnly: true,
      },
      pageRequest(query.page, query.limit),
    );
    return { ...page, items: await this.views.summaries(page.items, userId) };
  }

  async product(
    idOrSlug: string,
    userId?: string,
    includeInactive = false,
  ): Promise<ProductDetail> {
    const record = isUuid(idOrSlug)
      ? await this.products.findById(idOrSlug)
      : await this.products.findBySlug(idOrSlug);
    if (!record || (!record.isActive && !includeInactive)) {
      throw DomainError.notFound('Product not found');
    }
    const [images, category, favorites] = await Promise.all([
      this.products.images(record.id),
      this.categories.findById(record.categoryId),
      userId ? this.products.favoriteIds(userId, [record.id]) : Promise.resolve(new Set<string>()),
    ]);
    return toDetail(
      record,
      images,
      category
        ? { id: category.id, name: category.name, slug: category.slug }
        : { id: record.categoryId, name: '', slug: '' },
      favorites.has(record.id),
      this.clock(),
    );
  }

  storeSettings(): Promise<StoreSettings> {
    return this.settings.get();
  }

  /** A category (id or slug) and its sub-categories. */
  async categoryIds(idOrSlug: string, includeInactive: boolean): Promise<string[]> {
    const rows = await this.categories.all(includeInactive);
    const match = rows.find((r) => r.id === idOrSlug || r.slug === idOrSlug);
    if (!match) throw DomainError.notFound('Category not found');
    return withDescendants(rows, match.id);
  }
}
