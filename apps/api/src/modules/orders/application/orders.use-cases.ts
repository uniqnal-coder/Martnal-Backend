import {
  canTransition,
  customerCanCancel,
  LIVE_PAYMENT_METHODS,
  orderStatusMessage,
  type OrderStatus,
  type Paged,
  type PaymentMethod,
  type PaymentStatus,
} from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { mapPaged, pageRequest } from '../../../core/domain/paging';
import type { Notifier } from '../../notifications/domain/notification';
import {
  customerView,
  staffView,
  type Order,
  type OrderFilter,
  type OrderRecord,
  type OrderRepository,
} from '../domain/order';

export interface PlaceOrderInput {
  addressId: string;
  paymentMethod: PaymentMethod;
  notes?: string | null;
}

/** Shoppers: checkout, their orders, cancelling before the store starts on it. */
export class CustomerOrdersUseCases {
  constructor(
    private readonly orders: OrderRepository,
    private readonly notifier: Notifier,
  ) {}

  async place(userId: string, input: PlaceOrderInput): Promise<Order> {
    if (!LIVE_PAYMENT_METHODS.includes(input.paymentMethod)) {
      throw DomainError.invalid(
        'That payment method is not available yet, choose cash on delivery',
      );
    }
    const id = await this.orders.place(
      userId,
      input.addressId,
      input.paymentMethod,
      input.notes?.trim() || null,
    );
    const order = await this.require(id);
    await this.notifier.notify(userId, {
      type: 'order',
      ...orderStatusMessage('placed', order.number),
      data: { orderId: order.id, status: 'placed' },
    });
    return customerView(order);
  }

  async list(
    userId: string,
    query: { status?: OrderStatus; page?: number; limit?: number },
  ): Promise<Paged<Order>> {
    const page = await this.orders.list(
      { userId, status: query.status },
      pageRequest(query.page, query.limit),
    );
    return mapPaged(page, customerView);
  }

  async get(userId: string, id: string): Promise<Order> {
    const order = await this.orders.findById(id);
    // Someone else's order is "not found", not "forbidden": ids are not confirmed to exist.
    if (!order || order.userId !== userId) throw DomainError.notFound('Order not found');
    return customerView(order);
  }

  async cancel(userId: string, id: string): Promise<Order> {
    const order = await this.get(userId, id);
    if (!customerCanCancel(order.status)) {
      throw DomainError.conflict(
        'This order is already being prepared; contact support to cancel it',
      );
    }
    await this.orders.setStatus(id, 'cancelled', userId, 'Cancelled by the customer', true);
    return customerView(await this.require(id));
  }

  private async require(id: string): Promise<OrderRecord> {
    const order = await this.orders.findById(id);
    if (!order) throw DomainError.notFound('Order not found');
    return order;
  }
}

/** Staff: every order, moving it along, payments. */
export class StaffOrdersUseCases {
  constructor(
    private readonly orders: OrderRepository,
    private readonly notifier: Notifier,
  ) {}

  async list(
    filter: Omit<OrderFilter, 'userId'>,
    page?: number,
    limit?: number,
  ): Promise<Paged<Order>> {
    if (filter.from && filter.to && filter.from > filter.to) {
      throw DomainError.invalid('The start date is after the end date');
    }
    return mapPaged(await this.orders.list(filter, pageRequest(page, limit)), staffView);
  }

  async get(id: string): Promise<Order> {
    return staffView(await this.require(id));
  }

  async setStatus(
    actorId: string,
    id: string,
    status: OrderStatus,
    note?: string | null,
  ): Promise<Order> {
    const order = await this.require(id);
    if (!canTransition(order.status, status)) {
      throw DomainError.conflict(`An order that is ${order.status} cannot become ${status}`);
    }
    await this.orders.setStatus(id, status, actorId, note?.trim() || null, false);
    const updated = await this.require(id);
    if (updated.userId) {
      await this.notifier.notify(updated.userId, {
        type: 'order',
        ...orderStatusMessage(status, updated.number),
        data: { orderId: updated.id, status },
      });
    }
    return staffView(updated);
  }

  async setPaymentStatus(id: string, status: PaymentStatus): Promise<Order> {
    await this.require(id);
    await this.orders.setPaymentStatus(id, status);
    return staffView(await this.require(id));
  }

  private async require(id: string): Promise<OrderRecord> {
    const order = await this.orders.findById(id);
    if (!order) throw DomainError.notFound('Order not found');
    return order;
  }
}
