import { Module } from '@nestjs/common';
import { IMAGE_STORE, type ImageStore } from '../../core/domain/image-store';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import {
  AdminBannersUseCases,
  AdminCategoriesUseCases,
  AdminProductsUseCases,
  UpdateSettingsUseCase,
} from './application/admin-catalog.use-cases';
import { CatalogUseCases } from './application/catalog.use-cases';
import {
  BANNER_REPOSITORY,
  CATEGORY_REPOSITORY,
  CLOCK,
  PRODUCT_REPOSITORY,
  SETTINGS_REPOSITORY,
  type BannerRepository,
  type CategoryRepository,
  type Clock,
  type ProductRepository,
  type SettingsRepository,
} from './domain/ports';
import { SupabaseBannerRepository } from './infrastructure/supabase-banner.repository';
import { SupabaseCategoryRepository } from './infrastructure/supabase-category.repository';
import { SupabaseProductRepository } from './infrastructure/supabase-product.repository';
import { SupabaseSettingsRepository } from './infrastructure/supabase-settings.repository';
import {
  AdminBannersController,
  AdminCategoriesController,
  AdminProductsController,
  AdminSettingsController,
} from './presentation/admin-catalog.controller';
import { CatalogController } from './presentation/catalog.controller';

/** Products, categories, banners and store settings: storefront and admin. */
@Module({
  controllers: [
    CatalogController,
    AdminProductsController,
    AdminCategoriesController,
    AdminBannersController,
    AdminSettingsController,
  ],
  providers: [
    { provide: CLOCK, useValue: (() => new Date()) satisfies Clock },
    {
      provide: PRODUCT_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): ProductRepository => new SupabaseProductRepository(db),
    },
    {
      provide: CATEGORY_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): CategoryRepository => new SupabaseCategoryRepository(db),
    },
    {
      provide: BANNER_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): BannerRepository => new SupabaseBannerRepository(db),
    },
    {
      provide: SETTINGS_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): SettingsRepository => new SupabaseSettingsRepository(db),
    },
    {
      provide: CatalogUseCases,
      inject: [
        PRODUCT_REPOSITORY,
        CATEGORY_REPOSITORY,
        BANNER_REPOSITORY,
        SETTINGS_REPOSITORY,
        CLOCK,
      ],
      useFactory: (
        p: ProductRepository,
        c: CategoryRepository,
        b: BannerRepository,
        s: SettingsRepository,
        clock: Clock,
      ) => new CatalogUseCases(p, c, b, s, clock),
    },
    {
      provide: AdminProductsUseCases,
      inject: [PRODUCT_REPOSITORY, CATEGORY_REPOSITORY, IMAGE_STORE, CatalogUseCases, CLOCK],
      useFactory: (
        p: ProductRepository,
        c: CategoryRepository,
        images: ImageStore,
        catalog: CatalogUseCases,
        clock: Clock,
      ) => new AdminProductsUseCases(p, c, images, catalog, clock),
    },
    {
      provide: AdminCategoriesUseCases,
      inject: [CATEGORY_REPOSITORY, IMAGE_STORE, CatalogUseCases],
      useFactory: (c: CategoryRepository, images: ImageStore, catalog: CatalogUseCases) =>
        new AdminCategoriesUseCases(c, images, catalog),
    },
    {
      provide: AdminBannersUseCases,
      inject: [BANNER_REPOSITORY, IMAGE_STORE],
      useFactory: (b: BannerRepository, images: ImageStore) => new AdminBannersUseCases(b, images),
    },
    {
      provide: UpdateSettingsUseCase,
      inject: [SETTINGS_REPOSITORY],
      useFactory: (s: SettingsRepository) => new UpdateSettingsUseCase(s),
    },
  ],
  exports: [PRODUCT_REPOSITORY, SETTINGS_REPOSITORY, CLOCK, CatalogUseCases],
})
export class CatalogModule {}
