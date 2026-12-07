import { ORDER_STATUSES, type OrderStatus, type Paged, type Role } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { paged, type PageRequest } from '../../../core/domain/paging';
import {
  num,
  requireDb,
  searchTerm,
  unwrap,
  unwrapRows,
} from '../../../infrastructure/supabase/db';
import {
  toProfile,
  type ProfileRow,
} from '../../account/infrastructure/supabase-account.repositories';
import type {
  CustomerPatch,
  CustomerRepository,
  CustomerSummary,
  DashboardRepository,
  DashboardStats,
} from '../domain/admin';

interface StatsJson {
  revenue: number | string;
  orders: number;
  previousRevenue: number | string;
  previousOrders: number;
  customers: number;
  pendingOrders: number;
  lowStockProducts: number;
  revenueByDay: { date: string; revenue: number | string; orders: number }[];
  ordersByStatus: Partial<Record<OrderStatus, number>>;
  topProducts: {
    productId: string | null;
    name: string;
    imageUrl: string | null;
    quantity: number;
    revenue: number | string;
  }[];
}

export class SupabaseDashboardRepository implements DashboardRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  async stats(days: number): Promise<DashboardStats> {
    const s = unwrap(
      await requireDb(this.client).rpc('admin_dashboard', { p_days: days }),
      'the dashboard',
    ) as StatsJson;
    return {
      revenue: num(s.revenue),
      orders: s.orders,
      previousRevenue: num(s.previousRevenue),
      previousOrders: s.previousOrders,
      customers: s.customers,
      pendingOrders: s.pendingOrders,
      lowStockProducts: s.lowStockProducts,
      revenueByDay: s.revenueByDay.map((d) => ({
        date: d.date,
        revenue: num(d.revenue),
        orders: d.orders,
      })),
      ordersByStatus: Object.fromEntries(
        ORDER_STATUSES.map((st) => [st, s.ordersByStatus?.[st] ?? 0]),
      ) as Record<OrderStatus, number>,
      topProducts: (s.topProducts ?? []).map((t) => ({ ...t, revenue: num(t.revenue) })),
    };
  }
}

interface CustomerRow extends ProfileRow {
  order_count: number;
  total_spent: number | string;
  last_order_at: string | null;
}

const COLUMNS =
  'id, email, full_name, phone, avatar_url, role, membership, suspended_until, created_at, order_count, total_spent, last_order_at';

const toCustomer = (r: CustomerRow): CustomerSummary => ({
  ...toProfile(r),
  orderCount: r.order_count,
  totalSpent: num(r.total_spent),
  lastOrderAt: r.last_order_at ? new Date(r.last_order_at).toISOString() : null,
});

export class SupabaseCustomerRepository implements CustomerRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async list(
    filter: { q?: string; role?: Role },
    page: PageRequest,
  ): Promise<Paged<CustomerSummary>> {
    let query = this.db.from('admin_customers').select(COLUMNS, { count: 'exact' });
    if (filter.role) query = query.eq('role', filter.role);
    const q = searchTerm(filter.q);
    if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,phone.ilike.%${q}%`);
    const result = await query
      .order('created_at', { ascending: false })
      .order('id')
      .range(page.from, page.to);
    const rows = unwrapRows(
      result as unknown as {
        data: CustomerRow[] | null;
        error: { code?: string; message?: string } | null;
      },
      'the customers',
    );
    return paged(rows.map(toCustomer), result.count ?? rows.length, page);
  }

  async findById(id: string): Promise<CustomerSummary | null> {
    const row = unwrap(
      await this.db.from('admin_customers').select(COLUMNS).eq('id', id).maybeSingle(),
      'the customer',
    ) as unknown as CustomerRow | null;
    return row ? toCustomer(row) : null;
  }

  async update(id: string, patch: CustomerPatch): Promise<void> {
    const row: Record<string, unknown> = {};
    if (patch.membership !== undefined) row.membership = patch.membership;
    if (patch.role !== undefined) row.role = patch.role;
    if (patch.suspendedUntil !== undefined)
      row.suspended_until = patch.suspendedUntil?.toISOString() ?? null;
    if (Object.keys(row).length === 0) return;
    unwrap(await this.db.from('profiles').update(row).eq('id', id), 'saving the customer');
  }
}
