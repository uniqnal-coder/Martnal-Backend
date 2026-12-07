import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { NotificationsUseCases } from './application/notifications.use-cases';
import { BestEffortNotifier } from './infrastructure/best-effort.notifier';
import {
  NOTIFICATION_REPOSITORY,
  NOTIFIER,
  type NotificationRepository,
  type Notifier,
} from './domain/notification';
import { SupabaseNotificationRepository } from './infrastructure/supabase-notification.repository';
import {
  AdminNotificationsController,
  NotificationsController,
} from './presentation/notifications.controller';

@Module({
  controllers: [NotificationsController, AdminNotificationsController],
  providers: [
    {
      provide: NOTIFICATION_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): NotificationRepository =>
        new SupabaseNotificationRepository(db),
    },
    {
      provide: NOTIFIER,
      inject: [NOTIFICATION_REPOSITORY],
      useFactory: (n: NotificationRepository): Notifier => new BestEffortNotifier(n),
    },
    {
      provide: NotificationsUseCases,
      inject: [NOTIFICATION_REPOSITORY],
      useFactory: (n: NotificationRepository) => new NotificationsUseCases(n),
    },
  ],
  exports: [NOTIFIER],
})
export class NotificationsModule {}
