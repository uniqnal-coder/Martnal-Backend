export const ORDER_STATUSES = [
  'placed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ['cash_on_delivery', 'card'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** Methods customers can choose today. Card needs a payment provider first. */
export const LIVE_PAYMENT_METHODS: readonly PaymentMethod[] = ['cash_on_delivery'];

export const PAYMENT_STATUSES = ['pending', 'paid', 'refunded'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  placed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/** Statuses an order may move to from `from` (staff side). */
export function allowedNextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return NEXT[from];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return NEXT[from].includes(to);
}

/** Customers may cancel only before the store starts working on the order. */
export function customerCanCancel(status: OrderStatus): boolean {
  return status === 'placed';
}

export const NOTIFICATION_TYPES = ['order', 'promo', 'system'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** What the customer is told when their order moves. */
export function orderStatusMessage(
  status: OrderStatus,
  number: string,
): { title: string; body: string } {
  switch (status) {
    case 'placed':
      return { title: 'Order placed', body: `Your order #${number} has been placed successfully.` };
    case 'processing':
      return { title: 'Order processing', body: `We are preparing your order #${number}.` };
    case 'shipped':
      return { title: 'Order shipped', body: `Your order #${number} is on its way.` };
    case 'delivered':
      return { title: 'Order delivered', body: `Your order #${number} has been delivered. Enjoy!` };
    case 'cancelled':
      return { title: 'Order cancelled', body: `Your order #${number} has been cancelled.` };
  }
}
