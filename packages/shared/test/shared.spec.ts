import {
  allowedNextStatuses,
  canTransition,
  clampLimit,
  clampPage,
  customerCanCancel,
  discountPercent,
  hasRole,
  roundMoney,
  slugify,
} from '../src';

describe('roles', () => {
  it('orders roles from customer to super_admin', () => {
    expect(hasRole('super_admin', 'admin')).toBe(true);
    expect(hasRole('admin', 'staff')).toBe(true);
    expect(hasRole('staff', 'admin')).toBe(false);
    expect(hasRole('customer', 'staff')).toBe(false);
  });
});

describe('order status', () => {
  it('moves forward one step at a time', () => {
    expect(canTransition('placed', 'processing')).toBe(true);
    expect(canTransition('processing', 'shipped')).toBe(true);
    expect(canTransition('shipped', 'delivered')).toBe(true);
    expect(canTransition('placed', 'delivered')).toBe(false);
    expect(canTransition('shipped', 'processing')).toBe(false);
  });
  it('can be cancelled until delivered', () => {
    expect(canTransition('shipped', 'cancelled')).toBe(true);
    expect(allowedNextStatuses('delivered')).toEqual([]);
    expect(allowedNextStatuses('cancelled')).toEqual([]);
  });
  it('lets customers cancel only placed orders', () => {
    expect(customerCanCancel('placed')).toBe(true);
    expect(customerCanCancel('processing')).toBe(false);
  });
});

describe('catalog helpers', () => {
  it('computes the discount percent', () => {
    expect(discountPercent(79.99, 99.99)).toBe(20);
    expect(discountPercent(39.99, 49.99)).toBe(20);
    expect(discountPercent(50, null)).toBeNull();
    expect(discountPercent(50, 40)).toBeNull();
  });
  it('rounds money to cents', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(79.99 + 39.99 + 129.99)).toBe(249.97);
  });
  it('slugifies names', () => {
    expect(slugify('Brake Disc (Front)')).toBe('brake-disc-front');
    expect(slugify('  Car Battery 12V 70Ah ')).toBe('car-battery-12v-70ah');
  });
  it('clamps paging', () => {
    expect(clampPage(undefined)).toBe(1);
    expect(clampPage(0)).toBe(1);
    expect(clampLimit(500)).toBe(100);
    expect(clampLimit(undefined)).toBe(20);
  });
});
