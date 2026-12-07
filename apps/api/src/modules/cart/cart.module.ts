import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { CatalogModule } from '../catalog/catalog.module';
import {
  CLOCK,
  PRODUCT_REPOSITORY,
  SETTINGS_REPOSITORY,
  type Clock,
  type ProductRepository,
  type SettingsRepository,
} from '../catalog/domain/ports';
import { CartUseCases } from './application/cart.use-cases';
import { CART_REPOSITORY, type CartRepository } from './domain/cart';
import { SupabaseCartRepository } from './infrastructure/supabase-cart.repository';
import { CartController } from './presentation/cart.controller';

@Module({
  imports: [CatalogModule],
  controllers: [CartController],
  providers: [
    {
      provide: CART_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): CartRepository => new SupabaseCartRepository(db),
    },
    {
      provide: CartUseCases,
      inject: [CART_REPOSITORY, PRODUCT_REPOSITORY, SETTINGS_REPOSITORY, CLOCK],
      useFactory: (c: CartRepository, p: ProductRepository, s: SettingsRepository, clock: Clock) =>
        new CartUseCases(c, p, s, clock),
    },
  ],
})
export class CartModule {}
