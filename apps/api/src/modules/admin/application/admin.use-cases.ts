import { hasRole, type Paged, type Role } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { mapPaged, pageRequest } from '../../../core/domain/paging';
import type { AddressRepository } from '../../account/domain/account';
import type { AuthUser } from '../../auth/domain/auth-user';
import { ProductViews } from '../../catalog/application/product-views';
import type { Clock, ProductRepository } from '../../catalog/domain/ports';
import { staffView, type OrderRepository } from '../../orders/domain/order';
import {
  changePercent,
  type CustomerDetail,
  type CustomerPatch,
  type CustomerRepository,
  type CustomerSummary,
  type Dashboard,
  type DashboardRepository,
} from '../domain/admin';

export const DASHBOARD_DAYS = [7, 30, 90, 365] as const;

export class DashboardUseCase {
  private readonly views: ProductViews;

  constructor(
    private readonly stats: DashboardRepository,
    private readonly orders: OrderRepository,
    private readonly products: ProductRepository,
    clock: Clock,
  ) {
    this.views = new ProductViews(products, clock);
  }

  async execute(days: number): Promise<Dashboard> {
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      throw DomainError.invalid('Choose between 1 and 365 days');
    }
    const first = pageRequest(1, 8);
    const [s, recent, low, out] = await Promise.all([
      this.stats.stats(days),
      this.orders.list({}, first),
      this.products.list({ sort: 'newest', status: 'low_stock', activeOnly: true }, first),
      this.products.list({ sort: 'newest', status: 'out_of_stock', activeOnly: true }, first),
    ]);
    const attention = [...out.items, ...low.items].sort((a, b) => a.stock - b.stock).slice(0, 8);
    return {
      kpis: {
        revenue: s.revenue,
        orders: s.orders,
        customers: s.customers,
        averageOrderValue: s.orders ? Math.round((s.revenue / s.orders) * 100) / 100 : 0,
        pendingOrders: s.pendingOrders,
        lowStockProducts: s.lowStockProducts,
        revenueChangePercent: changePercent(s.revenue, s.previousRevenue),
        ordersChangePercent: changePercent(s.orders, s.previousOrders),
      },
      revenueByDay: s.revenueByDay,
      ordersByStatus: s.ordersByStatus,
      topProducts: s.topProducts,
      recentOrders: recent.items.map(staffView),
      lowStock: await this.views.summaries(attention),
    };
  }
}

export class CustomersUseCases {
  constructor(
    private readonly customers: CustomerRepository,
    private readonly addresses: AddressRepository,
    private readonly orders: OrderRepository,
  ) {}

  list(
    filter: { q?: string; role?: Role },
    page?: number,
    limit?: number,
  ): Promise<Paged<CustomerSummary>> {
    return this.customers.list(filter, pageRequest(page, limit));
  }

  async get(id: string): Promise<CustomerDetail> {
    const customer = await this.customers.findById(id);
    if (!customer) throw DomainError.notFound('Customer not found');
    const [addresses, orders] = await Promise.all([
      this.addresses.list(id),
      this.orders.list({ userId: id }, pageRequest(1, 10)),
    ]);
    return { ...customer, addresses, recentOrders: mapPaged(orders, staffView).items };
  }

  /**
   * Staff change membership and suspensions of customers. Only a super admin changes roles or
   * touches another staff account; nobody changes their own role or suspends themselves.
   */
  async update(actor: AuthUser, id: string, patch: CustomerPatch): Promise<CustomerDetail> {
    const target = await this.customers.findById(id);
    if (!target) throw DomainError.notFound('Customer not found');
    const isSuper = hasRole(actor.role, 'super_admin');
    if (patch.role !== undefined) {
      if (!isSuper) throw DomainError.forbidden('Only a super admin can change roles');
      if (actor.id === id) throw DomainError.forbidden('You cannot change your own role');
    }
    if (target.role !== 'customer' && !isSuper) {
      throw DomainError.forbidden('Only a super admin can change staff accounts');
    }
    if (patch.suspendedUntil && actor.id === id) {
      throw DomainError.forbidden('You cannot suspend yourself');
    }
    if (patch.suspendedUntil && patch.suspendedUntil <= new Date()) {
      throw DomainError.invalid('A suspension must end in the future (send null to lift it)');
    }
    await this.customers.update(id, patch);
    return this.get(id);
  }
}
