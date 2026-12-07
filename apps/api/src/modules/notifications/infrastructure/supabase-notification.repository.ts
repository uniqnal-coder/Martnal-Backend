import type { NotificationType } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PageRequest } from '../../../core/domain/paging';
import { requireDb, unwrap, unwrapRows } from '../../../infrastructure/supabase/db';
import type {
  NewNotification,
  Notification,
  NotificationPage,
  NotificationRepository,
} from '../domain/notification';

interface NotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

const toNotification = (r: NotificationRow): Notification => ({
  id: r.id,
  type: r.type,
  title: r.title,
  body: r.body,
  data: r.data ?? {},
  readAt: r.read_at ? new Date(r.read_at).toISOString() : null,
  createdAt: new Date(r.created_at).toISOString(),
});

export class SupabaseNotificationRepository implements NotificationRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async list(userId: string, page: PageRequest): Promise<NotificationPage> {
    const [result, unread] = await Promise.all([
      this.db
        .from('notifications')
        .select('id, type, title, body, data, read_at, created_at', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .order('id')
        .range(page.from, page.to),
      this.db
        .from('notifications')
        .select('id', { head: true, count: 'exact' })
        .eq('user_id', userId)
        .is('read_at', null),
    ]);
    const rows = unwrapRows<NotificationRow>(result, 'your notifications');
    unwrap(unread);
    return {
      items: rows.map(toNotification),
      total: result.count ?? rows.length,
      page: page.page,
      limit: page.limit,
      unreadCount: unread.count ?? 0,
    };
  }

  async markRead(userId: string, id: string): Promise<void> {
    unwrap(
      await this.db
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('id', id)
        .is('read_at', null),
    );
  }

  async markAllRead(userId: string): Promise<void> {
    unwrap(
      await this.db
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', userId)
        .is('read_at', null),
    );
  }

  async create(userId: string, n: NewNotification): Promise<void> {
    unwrap(
      await this.db
        .from('notifications')
        .insert({
          user_id: userId,
          type: n.type,
          title: n.title,
          body: n.body,
          data: n.data ?? {},
        }),
    );
  }

  async broadcast(title: string, body: string): Promise<number> {
    const sent = unwrap(
      await this.db.rpc('broadcast_notification', { p_title: title, p_body: body }),
      'sending the notification',
    );
    return Number(sent ?? 0);
  }
}
