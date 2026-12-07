import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { AccountModule } from '../account/account.module';
import { ADDRESS_REPOSITORY, type AddressRepository } from '../account/domain/account';
import { CatalogModule } from '../catalog/catalog.module';
import {
  CLOCK,
  PRODUCT_REPOSITORY,
  type Clock,
  type ProductRepository,
} from '../catalog/domain/ports';
import { ORDER_REPOSITORY, type OrderRepository } from '../orders/domain/order';
import { OrdersModule } from '../orders/orders.module';
import { CustomersUseCases, DashboardUseCase } from './application/admin.use-cases';
import {
  CUSTOMER_REPOSITORY,
  DASHBOARD_REPOSITORY,
  type CustomerRepository,
  type DashboardRepository,
} from './domain/admin';
import {
  SupabaseCustomerRepository,
  SupabaseDashboardRepository,
} from './infrastructure/supabase-admin.repositories';
import { AdminController } from './presentation/admin.controller';

/** Dashboard numbers and customer management for the admin dashboard. */
@Module({
  imports: [CatalogModule, OrdersModule, AccountModule],
  controllers: [AdminController],
  providers: [
    {
      provide: DASHBOARD_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): DashboardRepository => new SupabaseDashboardRepository(db),
    },
    {
      provide: CUSTOMER_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): CustomerRepository => new SupabaseCustomerRepository(db),
    },
    {
      provide: DashboardUseCase,
      inject: [DASHBOARD_REPOSITORY, ORDER_REPOSITORY, PRODUCT_REPOSITORY, CLOCK],
      useFactory: (
        d: DashboardRepository,
        o: OrderRepository,
        p: ProductRepository,
        clock: Clock,
      ) => new DashboardUseCase(d, o, p, clock),
    },
    {
      provide: CustomersUseCases,
      inject: [CUSTOMER_REPOSITORY, ADDRESS_REPOSITORY, ORDER_REPOSITORY],
      useFactory: (c: CustomerRepository, a: AddressRepository, o: OrderRepository) =>
        new CustomersUseCases(c, a, o),
    },
  ],
})
export class AdminModule {}
