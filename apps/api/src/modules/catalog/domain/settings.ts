export interface StoreSettings {
  currency: 'USD';
  shippingFee: number;
  freeShippingThreshold: number | null;
  deliveryMinDays: number;
  deliveryMaxDays: number;
  supportPhone: string | null;
  supportEmail: string | null;
}

export type StoreSettingsPatch = Partial<Omit<StoreSettings, 'currency'>>;

/** Shipping for a cart/order subtotal. */
export function shippingFor(subtotal: number, s: StoreSettings): number {
  if (subtotal <= 0) return 0;
  if (s.freeShippingThreshold !== null && subtotal >= s.freeShippingThreshold) return 0;
  return s.shippingFee;
}
