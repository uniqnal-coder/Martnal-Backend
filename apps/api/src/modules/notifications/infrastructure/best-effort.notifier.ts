import { Logger } from '@nestjs/common';
import type { NewNotification, NotificationRepository, Notifier } from '../domain/notification';

/**
 * Notifications are a side effect: a failure is logged and never undoes the action that
 * caused it (an order is placed even if its "Order placed" notice could not be saved).
 */
export class BestEffortNotifier implements Notifier {
  private readonly logger = new Logger('Notifier');

  constructor(private readonly notifications: NotificationRepository) {}

  async notify(userId: string, n: NewNotification): Promise<void> {
    try {
      await this.notifications.create(userId, n);
    } catch (error) {
      this.logger.warn(
        `Could not notify ${userId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
