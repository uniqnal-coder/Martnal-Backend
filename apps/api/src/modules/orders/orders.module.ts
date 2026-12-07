import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { NOTIFIER, type Notifier } from '../notifications/domain/notification';
import { NotificationsModule } from '../notifications/notifications.module';
import { CustomerOrdersUseCases, StaffOrdersUseCases } from './application/orders.use-cases';
import { ORDER_REPOSITORY, type OrderRepository } from './domain/order';
import { SupabaseOrderRepository } from './infrastructure/supabase-order.repository';
import { AdminOrdersController, MyOrdersController } from './presentation/orders.controller';

@Module({
  imports: [NotificationsModule],
  controllers: [MyOrdersController, AdminOrdersController],
  providers: [
    {
      provide: ORDER_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): OrderRepository => new SupabaseOrderRepository(db),
    },
    {
      provide: CustomerOrdersUseCases,
      inject: [ORDER_REPOSITORY, NOTIFIER],
      useFactory: (o: OrderRepository, n: Notifier) => new CustomerOrdersUseCases(o, n),
    },
    {
      provide: StaffOrdersUseCases,
      inject: [ORDER_REPOSITORY, NOTIFIER],
      useFactory: (o: OrderRepository, n: Notifier) => new StaffOrdersUseCases(o, n),
    },
  ],
  exports: [ORDER_REPOSITORY],
})
export class OrdersModule {}
