import type { NotificationType, Paged } from '@martnal/shared';
import type { PageRequest } from '../../../core/domain/paging';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage extends Paged<Notification> {
  unreadCount: number;
}

export interface NewNotification {
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface NotificationRepository {
  list(userId: string, page: PageRequest): Promise<NotificationPage>;
  markRead(userId: string, id: string): Promise<void>;
  markAllRead(userId: string): Promise<void>;
  create(userId: string, n: NewNotification): Promise<void>;
  /** A promo to every customer; returns how many were sent. */
  broadcast(title: string, body: string): Promise<number>;
}
export const NOTIFICATION_REPOSITORY = Symbol('NOTIFICATION_REPOSITORY');

/** What other modules use to tell someone something (orders → "Order shipped"). */
export interface Notifier {
  notify(userId: string, n: NewNotification): Promise<void>;
}
export const NOTIFIER = Symbol('NOTIFIER');
