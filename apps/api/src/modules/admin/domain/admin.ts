import type { Membership, OrderStatus, Paged, Role } from '@martnal/shared';
import type { PageRequest } from '../../../core/domain/paging';
import type { Address, Profile } from '../../account/domain/account';
import type { ProductSummary } from '../../catalog/domain/product';
import type { Order } from '../../orders/domain/order';

/** Raw numbers from the database for the last `days` days. */
export interface DashboardStats {
  revenue: number;
  orders: number;
  previousRevenue: number;
  previousOrders: number;
  customers: number;
  pendingOrders: number;
  lowStockProducts: number;
  revenueByDay: { date: string; revenue: number; orders: number }[];
  ordersByStatus: Record<OrderStatus, number>;
  topProducts: {
    productId: string | null;
    name: string;
    imageUrl: string | null;
    quantity: number;
    revenue: number;
  }[];
}

export interface Dashboard {
  kpis: {
    revenue: number;
    orders: number;
    customers: number;
    averageOrderValue: number;
    pendingOrders: number;
    lowStockProducts: number;
    revenueChangePercent: number;
    ordersChangePercent: number;
  };
  revenueByDay: DashboardStats['revenueByDay'];
  ordersByStatus: DashboardStats['ordersByStatus'];
  topProducts: DashboardStats['topProducts'];
  recentOrders: Order[];
  lowStock: ProductSummary[];
}

/** Change against the previous period, in whole percent (+100 when it was zero before). */
export function changePercent(current: number, previous: number): number {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export interface CustomerSummary extends Profile {
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
}

export interface CustomerDetail extends CustomerSummary {
  addresses: Address[];
  recentOrders: Order[];
}

export interface CustomerPatch {
  membership?: Membership;
  suspendedUntil?: Date | null;
  role?: Role;
}

export interface DashboardRepository {
  stats(days: number): Promise<DashboardStats>;
}
export const DASHBOARD_REPOSITORY = Symbol('DASHBOARD_REPOSITORY');

export interface CustomerRepository {
  list(filter: { q?: string; role?: Role }, page: PageRequest): Promise<Paged<CustomerSummary>>;
  findById(id: string): Promise<CustomerSummary | null>;
  update(id: string, patch: CustomerPatch): Promise<void>;
}
export const CUSTOMER_REPOSITORY = Symbol('CUSTOMER_REPOSITORY');
