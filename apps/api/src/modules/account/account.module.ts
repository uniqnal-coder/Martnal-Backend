import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { CatalogModule } from '../catalog/catalog.module';
import {
  CLOCK,
  PRODUCT_REPOSITORY,
  type Clock,
  type ProductRepository,
} from '../catalog/domain/ports';
import {
  AddressUseCases,
  ProfileUseCases,
  WishlistUseCases,
} from './application/account.use-cases';
import {
  ACCOUNT_DELETER,
  ADDRESS_REPOSITORY,
  PROFILE_REPOSITORY,
  WISHLIST_REPOSITORY,
  type AccountDeleter,
  type AddressRepository,
  type ProfileRepository,
  type WishlistRepository,
} from './domain/account';
import {
  SupabaseAccountDeleter,
  SupabaseAddressRepository,
  SupabaseProfileRepository,
  SupabaseWishlistRepository,
} from './infrastructure/supabase-account.repositories';
import { MeController } from './presentation/me.controller';

@Module({
  imports: [CatalogModule],
  controllers: [MeController],
  providers: [
    {
      provide: PROFILE_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): ProfileRepository => new SupabaseProfileRepository(db),
    },
    {
      provide: ADDRESS_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): AddressRepository => new SupabaseAddressRepository(db),
    },
    {
      provide: WISHLIST_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): WishlistRepository => new SupabaseWishlistRepository(db),
    },
    {
      provide: ACCOUNT_DELETER,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): AccountDeleter => new SupabaseAccountDeleter(db),
    },
    {
      provide: ProfileUseCases,
      inject: [PROFILE_REPOSITORY, ACCOUNT_DELETER],
      useFactory: (p: ProfileRepository, d: AccountDeleter) => new ProfileUseCases(p, d),
    },
    {
      provide: AddressUseCases,
      inject: [ADDRESS_REPOSITORY],
      useFactory: (a: AddressRepository) => new AddressUseCases(a),
    },
    {
      provide: WishlistUseCases,
      inject: [WISHLIST_REPOSITORY, PRODUCT_REPOSITORY, CLOCK],
      useFactory: (w: WishlistRepository, p: ProductRepository, clock: Clock) =>
        new WishlistUseCases(w, p, clock),
    },
  ],
  exports: [ADDRESS_REPOSITORY],
})
export class AccountModule {}
