import type { OrderStatus, Paged, PaymentMethod, PaymentStatus } from '@martnal/shared';
import type { PageRequest } from '../../../core/domain/paging';

export interface OrderItem {
  id: string;
  productId: string | null;
  name: string;
  sku: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderEvent {
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface ShippingAddress {
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  area: string | null;
  street: string | null;
  details: string | null;
  postalCode: string | null;
}

export interface OrderCustomer {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
}

/** See docs/API.md Order. `customer` is only sent to staff. */
export interface Order {
  id: string;
  number: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  currency: 'USD';
  itemCount: number;
  shippingAddress: ShippingAddress;
  notes: string | null;
  estimatedDelivery: { minDays: number; maxDays: number };
  items: OrderItem[];
  events: OrderEvent[];
  placedAt: string;
  updatedAt: string;
  customer?: OrderCustomer;
}

/** An order with who placed it (null once their account is deleted). */
export interface OrderRecord extends Omit<Order, 'customer'> {
  userId: string | null;
  customer: OrderCustomer;
}

export function customerView(o: OrderRecord): Order {
  const { userId: _userId, customer: _customer, ...order } = o;
  return order;
}

export function staffView(o: OrderRecord): Order {
  const { userId: _userId, ...order } = o;
  return order;
}

export interface OrderFilter {
  userId?: string;
  status?: OrderStatus;
  /** Order number, customer name, phone or email. */
  q?: string;
  from?: Date;
  to?: Date;
}

export interface OrderRepository {
  /** Turns the cart into an order atomically (stock, prices, address); returns its id. */
  place(
    userId: string,
    addressId: string,
    method: PaymentMethod,
    notes: string | null,
  ): Promise<string>;
  findById(id: string): Promise<OrderRecord | null>;
  list(filter: OrderFilter, page: PageRequest): Promise<Paged<OrderRecord>>;
  setStatus(
    id: string,
    status: OrderStatus,
    actorId: string,
    note: string | null,
    asCustomer: boolean,
  ): Promise<void>;
  setPaymentStatus(id: string, status: PaymentStatus): Promise<void>;
}
export const ORDER_REPOSITORY = Symbol('ORDER_REPOSITORY');
