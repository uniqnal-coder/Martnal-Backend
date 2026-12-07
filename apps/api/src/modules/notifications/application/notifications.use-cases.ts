import { DomainError } from '../../../core/domain/domain-error';
import { pageRequest } from '../../../core/domain/paging';
import type { NotificationPage, NotificationRepository } from '../domain/notification';

export class NotificationsUseCases {
  constructor(private readonly notifications: NotificationRepository) {}

  list(userId: string, page?: number, limit?: number): Promise<NotificationPage> {
    return this.notifications.list(userId, pageRequest(page, limit));
  }

  markRead(userId: string, id: string): Promise<void> {
    return this.notifications.markRead(userId, id);
  }

  markAllRead(userId: string): Promise<void> {
    return this.notifications.markAllRead(userId);
  }

  async broadcast(title: string, body: string): Promise<{ sent: number }> {
    if (!title.trim() || !body.trim()) throw DomainError.invalid('Write a title and a message');
    return { sent: await this.notifications.broadcast(title.trim(), body.trim()) };
  }
}
