import { roundMoney } from '@martnal/shared';
import type { ProductSummary } from '../../catalog/domain/product';
import { shippingFor, type StoreSettings } from '../../catalog/domain/settings';

export const MAX_LINE_QUANTITY = 99;

export interface CartLineRecord {
  productId: string;
  quantity: number;
}

export interface CartLine {
  product: ProductSummary;
  quantity: number;
  lineTotal: number;
}

export interface Cart {
  items: CartLine[];
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  currency: 'USD';
  freeShippingThreshold: number | null;
}

/** Totals exactly as place_order computes them. */
export function buildCart(lines: CartLine[], settings: StoreSettings): Cart {
  const subtotal = roundMoney(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const shippingFee = shippingFor(subtotal, settings);
  return {
    items: lines,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal,
    shippingFee,
    total: roundMoney(subtotal + shippingFee),
    currency: 'USD',
    freeShippingThreshold: settings.freeShippingThreshold,
  };
}

export interface CartRepository {
  /** Oldest first (the order items were added). */
  lines(userId: string): Promise<CartLineRecord[]>;
  setQuantity(userId: string, productId: string, quantity: number): Promise<void>;
  remove(userId: string, productId: string): Promise<void>;
  clear(userId: string): Promise<void>;
}
export const CART_REPOSITORY = Symbol('CART_REPOSITORY');
