import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Paged } from '@martnal/shared';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import { Public } from '../../auth/presentation/decorators/public.decorator';
import { CatalogUseCases, type HomeFeed } from '../application/catalog.use-cases';
import type { Category } from '../domain/category';
import type { ProductDetail, ProductSummary } from '../domain/product';
import type { StoreSettings } from '../domain/settings';
import { ProductQueryDto } from './dto/catalog.dto';

/** What shoppers browse. Public; a signed-in shopper also sees their favourites marked. */
@ApiTags('catalog')
@Public()
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogUseCases) {}

  /** Banners, categories, featured products, special offers and new arrivals. */
  @Get('catalog/home')
  home(@CurrentUser() user?: AuthUser): Promise<HomeFeed> {
    return this.catalog.home(user?.id);
  }

  /** Active categories, top-level with their sub-categories. */
  @Get('categories')
  categories(): Promise<Category[]> {
    return this.catalog.categoryTree(false);
  }

  @Get('categories/:idOrSlug')
  category(@Param('idOrSlug') idOrSlug: string): Promise<Category> {
    return this.catalog.category(idOrSlug);
  }

  /** Search, filter and sort products. `category` includes its sub-categories. */
  @Get('products')
  products(
    @Query() query: ProductQueryDto,
    @CurrentUser() user?: AuthUser,
  ): Promise<Paged<ProductSummary>> {
    return this.catalog.listProducts(query, user?.id);
  }

  @Get('products/:idOrSlug')
  product(
    @Param('idOrSlug') idOrSlug: string,
    @CurrentUser() user?: AuthUser,
  ): Promise<ProductDetail> {
    return this.catalog.product(idOrSlug, user?.id);
  }

  /** Shipping fee, free-shipping threshold, delivery times, support contacts. */
  @Get('settings/store')
  settings(): Promise<StoreSettings> {
    return this.catalog.storeSettings();
  }
}
