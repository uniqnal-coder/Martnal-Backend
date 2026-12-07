import type { OrderStatus, Paged, PaymentMethod, PaymentStatus } from '@martnal/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { paged, type PageRequest } from '../../../core/domain/paging';
import {
  num,
  requireDb,
  searchTerm,
  unwrap,
  unwrapRows,
} from '../../../infrastructure/supabase/db';
import type { OrderFilter, OrderRecord, OrderRepository, ShippingAddress } from '../domain/order';

const COLUMNS =
  'id, number, user_id, status, payment_method, payment_status, subtotal, discount, shipping_fee, total, ' +
  'currency, item_count, shipping_address, customer_name, customer_email, customer_phone, notes, ' +
  'delivery_min_days, delivery_max_days, placed_at, updated_at, ' +
  'order_items (id, product_id, name, sku, image_url, unit_price, quantity, line_total), ' +
  'order_events (status, note, created_at)';

interface OrderRow {
  id: string;
  number: string;
  user_id: string | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal: number | string;
  discount: number | string;
  shipping_fee: number | string;
  total: number | string;
  item_count: number;
  shipping_address: Partial<ShippingAddress>;
  customer_name: string;
  customer_email: string | null;
  customer_phone: string | null;
  notes: string | null;
  delivery_min_days: number;
  delivery_max_days: number;
  placed_at: string;
  updated_at: string;
  order_items: {
    id: string;
    product_id: string | null;
    name: string;
    sku: string;
    image_url: string | null;
    unit_price: number | string;
    quantity: number;
    line_total: number | string;
  }[];
  order_events: { status: OrderStatus; note: string | null; created_at: string }[];
}

const iso = (v: string) => new Date(v).toISOString();

function toRecord(r: OrderRow): OrderRecord {
  const a = r.shipping_address ?? {};
  return {
    id: r.id,
    number: r.number,
    userId: r.user_id,
    status: r.status,
    paymentMethod: r.payment_method,
    paymentStatus: r.payment_status,
    subtotal: num(r.subtotal),
    discount: num(r.discount),
    shippingFee: num(r.shipping_fee),
    total: num(r.total),
    currency: 'USD',
    itemCount: r.item_count,
    shippingAddress: {
      label: a.label ?? '',
      recipientName: a.recipientName ?? '',
      phone: a.phone ?? '',
      city: a.city ?? '',
      area: a.area ?? null,
      street: a.street ?? null,
      details: a.details ?? null,
      postalCode: a.postalCode ?? null,
    },
    notes: r.notes,
    estimatedDelivery: { minDays: r.delivery_min_days, maxDays: r.delivery_max_days },
    items: (r.order_items ?? []).map((i) => ({
      id: i.id,
      productId: i.product_id,
      name: i.name,
      sku: i.sku,
      imageUrl: i.image_url,
      unitPrice: num(i.unit_price),
      quantity: i.quantity,
      lineTotal: num(i.line_total),
    })),
    events: (r.order_events ?? [])
      .map((e) => ({ status: e.status, note: e.note, createdAt: iso(e.created_at) }))
      .sort((x, y) => x.createdAt.localeCompare(y.createdAt)),
    placedAt: iso(r.placed_at),
    updatedAt: iso(r.updated_at),
    customer: {
      id: r.user_id ?? '',
      fullName: r.customer_name,
      email: r.customer_email,
      phone: r.customer_phone,
    },
  };
}

export class SupabaseOrderRepository implements OrderRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async place(
    userId: string,
    addressId: string,
    method: PaymentMethod,
    notes: string | null,
  ): Promise<string> {
    const id = unwrap(
      await this.db.rpc('place_order', {
        p_user: userId,
        p_address: addressId,
        p_payment: method,
        p_notes: notes,
      }),
      'placing the order',
    );
    return id as string;
  }

  async findById(id: string): Promise<OrderRecord | null> {
    const row = unwrap(
      await this.db.from('orders').select(COLUMNS).eq('id', id).maybeSingle(),
      'the order',
    ) as unknown as OrderRow | null;
    return row ? toRecord(row) : null;
  }

  async list(f: OrderFilter, page: PageRequest): Promise<Paged<OrderRecord>> {
    let query = this.db.from('orders').select(COLUMNS, { count: 'exact' });
    if (f.userId) query = query.eq('user_id', f.userId);
    if (f.status) query = query.eq('status', f.status);
    if (f.from) query = query.gte('placed_at', f.from.toISOString());
    if (f.to) query = query.lte('placed_at', f.to.toISOString());
    const q = searchTerm(f.q?.replace(/^#/, ''));
    if (q) {
      query = query.or(
        `number.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%,customer_email.ilike.%${q}%`,
      );
    }
    const result = await query
      .order('placed_at', { ascending: false })
      .order('id')
      .range(page.from, page.to);
    const rows = unwrapRows(
      result as unknown as {
        data: OrderRow[] | null;
        error: { code?: string; message?: string } | null;
      },
      'the orders',
    );
    return paged(rows.map(toRecord), result.count ?? rows.length, page);
  }

  async setStatus(
    id: string,
    status: OrderStatus,
    actorId: string,
    note: string | null,
    asCustomer: boolean,
  ): Promise<void> {
    unwrap(
      await this.db.rpc('set_order_status', {
        p_order: id,
        p_status: status,
        p_actor: actorId,
        p_note: note,
        p_as_customer: asCustomer,
      }),
      'updating the order',
    );
  }

  async setPaymentStatus(id: string, status: PaymentStatus): Promise<void> {
    unwrap(
      await this.db.from('orders').update({ payment_status: status }).eq('id', id),
      'updating the payment',
    );
  }
}
