import { slugify, type AdminProductStatus, type Paged, type ProductSort } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import type { ImageStore } from '../../../core/domain/image-store';
import { pageRequest } from '../../../core/domain/paging';
import { bannerProblems, toBanner, type Banner, type BannerInput } from '../domain/banner';
import { type Category, type CategoryInput } from '../domain/category';
import type {
  BannerRepository,
  CategoryRepository,
  Clock,
  ProductRepository,
  SettingsRepository,
} from '../domain/ports';
import {
  cleanList,
  productProblems,
  type ProductDetail,
  type ProductInput,
  type ProductPatch,
  type ProductSummary,
} from '../domain/product';
import type { StoreSettings, StoreSettingsPatch } from '../domain/settings';
import type { CatalogUseCases } from './catalog.use-cases';
import { ProductViews } from './product-views';

const MAX_IMAGES = 10;

export interface AdminProductQuery {
  q?: string;
  category?: string;
  status?: AdminProductStatus;
  sort?: ProductSort;
  page?: number;
  limit?: number;
}

export type ProductDraft = Omit<
  ProductInput,
  | 'slug'
  | 'compareAtPrice'
  | 'brand'
  | 'description'
  | 'features'
  | 'compatibleWith'
  | 'isActive'
  | 'isFeatured'
  | 'lowStockThreshold'
> &
  Partial<
    Pick<
      ProductInput,
      | 'slug'
      | 'compareAtPrice'
      | 'brand'
      | 'description'
      | 'features'
      | 'compatibleWith'
      | 'isActive'
      | 'isFeatured'
      | 'lowStockThreshold'
    >
  >;

/** Staff manage products and their pictures. */
export class AdminProductsUseCases {
  private readonly views: ProductViews;

  constructor(
    private readonly products: ProductRepository,
    private readonly categories: CategoryRepository,
    private readonly images: ImageStore,
    private readonly catalog: CatalogUseCases,
    clock: Clock,
  ) {
    this.views = new ProductViews(products, clock);
  }

  async list(query: AdminProductQuery): Promise<Paged<ProductSummary>> {
    const categoryIds = query.category
      ? await this.catalog.categoryIds(query.category, true)
      : undefined;
    const page = await this.products.list(
      {
        q: query.q,
        categoryIds,
        status: query.status,
        sort: query.sort ?? 'newest',
        activeOnly: false,
      },
      pageRequest(query.page, query.limit),
    );
    return { ...page, items: await this.views.summaries(page.items) };
  }

  get(id: string): Promise<ProductDetail> {
    return this.catalog.product(id, undefined, true);
  }

  async create(draft: ProductDraft): Promise<ProductDetail> {
    const input: ProductInput = {
      name: draft.name.trim(),
      sku: draft.sku.trim().toUpperCase(),
      slug: '',
      categoryId: draft.categoryId,
      price: draft.price,
      compareAtPrice: draft.compareAtPrice ?? null,
      stock: draft.stock,
      brand: draft.brand?.trim() || null,
      description: draft.description?.trim() ?? '',
      features: cleanList(draft.features, 12),
      compatibleWith: cleanList(draft.compatibleWith, 50),
      isActive: draft.isActive ?? true,
      isFeatured: draft.isFeatured ?? false,
      lowStockThreshold: draft.lowStockThreshold ?? 5,
    };
    this.check(input);
    await this.requireCategory(input.categoryId);
    input.slug = await this.uniqueSlug(draft.slug?.trim() || input.name);
    const created = await this.products.create(input);
    return this.get(created.id);
  }

  async update(id: string, patch: ProductPatch): Promise<ProductDetail> {
    const current = await this.products.findById(id);
    if (!current) throw DomainError.notFound('Product not found');
    const clean: ProductPatch = { ...patch };
    if (patch.name !== undefined) clean.name = patch.name.trim();
    if (patch.sku !== undefined) clean.sku = patch.sku.trim().toUpperCase();
    if (patch.brand !== undefined) clean.brand = patch.brand?.trim() || null;
    if (patch.description !== undefined) clean.description = patch.description.trim();
    if (patch.features !== undefined) clean.features = cleanList(patch.features, 12);
    if (patch.compatibleWith !== undefined)
      clean.compatibleWith = cleanList(patch.compatibleWith, 50);
    if (patch.slug !== undefined) clean.slug = await this.uniqueSlug(patch.slug, id);
    if (patch.categoryId !== undefined) await this.requireCategory(patch.categoryId);
    this.check({
      price: clean.price ?? current.price,
      compareAtPrice:
        clean.compareAtPrice !== undefined ? clean.compareAtPrice : current.compareAtPrice,
    });
    await this.products.update(id, clean);
    return this.get(id);
  }

  /** Never-ordered products are deleted; others are deactivated so order history stays whole. */
  async remove(id: string): Promise<{ deleted: boolean }> {
    const current = await this.products.findById(id);
    if (!current) throw DomainError.notFound('Product not found');
    if (await this.products.hasOrders(id)) {
      await this.products.update(id, { isActive: false });
      return { deleted: false };
    }
    const images = await this.products.images(id);
    await this.products.delete(id);
    await this.images.remove(images.map((i) => i.path));
    return { deleted: true };
  }

  async addImage(id: string, bytes: Buffer): Promise<ProductDetail> {
    if (!(await this.products.findById(id))) throw DomainError.notFound('Product not found');
    if ((await this.products.images(id)).length >= MAX_IMAGES) {
      throw DomainError.conflict(`A product can have up to ${MAX_IMAGES} pictures`);
    }
    const stored = await this.images.save(`products/${id}`, bytes);
    await this.products.addImage(id, stored);
    return this.get(id);
  }

  async removeImage(id: string, imageId: string): Promise<ProductDetail> {
    const removed = await this.products.removeImage(id, imageId);
    if (!removed) throw DomainError.notFound('Picture not found');
    await this.images.remove([removed.path]);
    return this.get(id);
  }

  async reorderImages(id: string, imageIds: string[]): Promise<ProductDetail> {
    const current = await this.products.images(id);
    const known = new Set(current.map((i) => i.id));
    if (
      imageIds.length !== current.length ||
      new Set(imageIds).size !== imageIds.length ||
      !imageIds.every((i) => known.has(i))
    ) {
      throw DomainError.invalid('Send every picture of the product exactly once');
    }
    await this.products.reorderImages(id, imageIds);
    return this.get(id);
  }

  private check(p: Pick<ProductInput, 'price' | 'compareAtPrice'>): void {
    const problems = productProblems(p);
    if (problems.length) throw DomainError.invalid(problems[0]!, problems);
  }

  private async requireCategory(id: string): Promise<void> {
    if (!(await this.categories.findById(id)))
      throw DomainError.invalid('That category does not exist');
  }

  private async uniqueSlug(source: string, exceptId?: string): Promise<string> {
    const base = slugify(source) || 'product';
    if (!(await this.products.slugTaken(base, exceptId))) return base;
    for (let n = 2; n < 50; n++) {
      const candidate = `${base.slice(0, 95)}-${n}`;
      if (!(await this.products.slugTaken(candidate, exceptId))) return candidate;
    }
    throw DomainError.conflict('Choose a different slug');
  }
}

export type CategoryDraft = Pick<CategoryInput, 'name' | 'icon'> &
  Partial<Omit<CategoryInput, 'name' | 'icon'>>;

/** Staff manage the two-level category tree. */
export class AdminCategoriesUseCases {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly images: ImageStore,
    private readonly catalog: CatalogUseCases,
  ) {}

  tree(): Promise<Category[]> {
    return this.catalog.categoryTree(true);
  }

  async create(draft: CategoryDraft): Promise<Category> {
    if (draft.parentId) await this.requireTopLevel(draft.parentId);
    const created = await this.categories.create({
      name: draft.name.trim(),
      slug: await this.uniqueSlug(draft.slug?.trim() || draft.name),
      description: draft.description?.trim() || null,
      icon: draft.icon,
      parentId: draft.parentId ?? null,
      sortOrder: draft.sortOrder ?? 0,
      isActive: draft.isActive ?? true,
    });
    return this.view(created.id);
  }

  async update(id: string, patch: Partial<CategoryInput>): Promise<Category> {
    if (!(await this.categories.findById(id))) throw DomainError.notFound('Category not found');
    const clean: Partial<CategoryInput> = { ...patch };
    if (patch.name !== undefined) clean.name = patch.name.trim();
    if (patch.description !== undefined) clean.description = patch.description?.trim() || null;
    if (patch.slug !== undefined) clean.slug = await this.uniqueSlug(patch.slug, id);
    if (patch.parentId) {
      if (patch.parentId === id) throw DomainError.invalid('A category cannot be its own parent');
      await this.requireTopLevel(patch.parentId);
    }
    await this.categories.update(id, clean);
    return this.view(id);
  }

  async remove(id: string): Promise<void> {
    if (!(await this.categories.findById(id))) throw DomainError.notFound('Category not found');
    const rows = await this.categories.all(true);
    if (rows.some((r) => r.parentId === id)) {
      throw DomainError.conflict('Move or delete its sub-categories first');
    }
    if (await this.categories.hasProducts(id)) {
      throw DomainError.conflict('Move its products to another category first');
    }
    const current = rows.find((r) => r.id === id);
    await this.categories.delete(id);
    if (current?.imagePath) await this.images.remove([current.imagePath]);
  }

  async setImage(id: string, bytes: Buffer): Promise<Category> {
    const current = await this.categories.findById(id);
    if (!current) throw DomainError.notFound('Category not found');
    const stored = await this.images.save('categories', bytes);
    await this.categories.setImage(id, stored);
    if (current.imagePath) await this.images.remove([current.imagePath]);
    return this.view(id);
  }

  private async view(id: string): Promise<Category> {
    const tree = await this.catalog.categoryTree(true);
    for (const top of tree) {
      if (top.id === id) return top;
      const child = top.children.find((c) => c.id === id);
      if (child) return child;
    }
    throw DomainError.notFound('Category not found');
  }

  private async requireTopLevel(parentId: string): Promise<void> {
    const parent = await this.categories.findById(parentId);
    if (!parent) throw DomainError.invalid('The parent category does not exist');
    if (parent.parentId) throw DomainError.invalid('Sub-categories cannot have sub-categories');
  }

  private async uniqueSlug(source: string, exceptId?: string): Promise<string> {
    const base = slugify(source) || 'category';
    if (!(await this.categories.slugTaken(base, exceptId))) return base;
    for (let n = 2; n < 50; n++) {
      const candidate = `${base.slice(0, 75)}-${n}`;
      if (!(await this.categories.slugTaken(candidate, exceptId))) return candidate;
    }
    throw DomainError.conflict('Choose a different slug');
  }
}

export type BannerDraft = Pick<BannerInput, 'title' | 'ctaLabel' | 'linkType'> &
  Partial<Omit<BannerInput, 'title' | 'ctaLabel' | 'linkType'>>;

/** Staff manage the home screen banners. */
export class AdminBannersUseCases {
  constructor(
    private readonly banners: BannerRepository,
    private readonly images: ImageStore,
  ) {}

  async list(): Promise<Banner[]> {
    return (await this.banners.all()).sort((a, b) => a.sortOrder - b.sortOrder).map(toBanner);
  }

  async create(draft: BannerDraft): Promise<Banner> {
    const input: BannerInput = {
      title: draft.title.trim(),
      highlight: draft.highlight?.trim() || null,
      subtitle: draft.subtitle?.trim() || null,
      ctaLabel: draft.ctaLabel.trim(),
      linkType: draft.linkType,
      linkId: draft.linkId ?? null,
      sortOrder: draft.sortOrder ?? 0,
      isActive: draft.isActive ?? true,
      startsAt: draft.startsAt ?? null,
      endsAt: draft.endsAt ?? null,
    };
    this.check(input);
    return toBanner(await this.banners.create(input));
  }

  async update(id: string, patch: Partial<BannerInput>): Promise<Banner> {
    const current = await this.banners.findById(id);
    if (!current) throw DomainError.notFound('Banner not found');
    const clean: Partial<BannerInput> = { ...patch };
    if (patch.highlight !== undefined) clean.highlight = patch.highlight?.trim() || null;
    if (patch.subtitle !== undefined) clean.subtitle = patch.subtitle?.trim() || null;
    // Switching to a link type without a target clears the old target.
    if (patch.linkType && patch.linkType !== 'category' && patch.linkType !== 'product') {
      clean.linkId = null;
    }
    this.check({ ...current, ...clean });
    return toBanner(await this.banners.update(id, clean));
  }

  async remove(id: string): Promise<void> {
    const current = await this.banners.findById(id);
    if (!current) throw DomainError.notFound('Banner not found');
    await this.banners.delete(id);
    if (current.imagePath) await this.images.remove([current.imagePath]);
  }

  async setImage(id: string, bytes: Buffer): Promise<Banner> {
    const current = await this.banners.findById(id);
    if (!current) throw DomainError.notFound('Banner not found');
    const stored = await this.images.save('banners', bytes);
    const updated = await this.banners.setImage(id, stored);
    if (current.imagePath) await this.images.remove([current.imagePath]);
    return toBanner(updated);
  }

  private check(b: Pick<BannerInput, 'linkType' | 'linkId' | 'startsAt' | 'endsAt'>): void {
    const problems = bannerProblems(b);
    if (problems.length) throw DomainError.invalid(problems[0]!, problems);
  }
}

/** Admins change shipping and support details. */
export class UpdateSettingsUseCase {
  constructor(private readonly settings: SettingsRepository) {}

  async execute(patch: StoreSettingsPatch): Promise<StoreSettings> {
    const current = await this.settings.get();
    const next = { ...current, ...patch };
    if (next.deliveryMaxDays < next.deliveryMinDays) {
      throw DomainError.invalid('The longest delivery time must be at least the shortest');
    }
    return this.settings.update(patch);
  }
}
