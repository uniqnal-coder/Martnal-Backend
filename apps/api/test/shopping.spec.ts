import { buildCart } from '../src/modules/cart/domain/cart';
import { SETTINGS } from './fakes/in-memory';
import { AHMAD, expectDomainError, HOME_ADDRESS, IDS, SARA, STAFF, world } from './fakes/world';

describe('cart', () => {
  it('prices the cart like the designs: 249.97 + 10.00 shipping = 259.97', async () => {
    const w = world();
    await w.cart.setQuantity(AHMAD, IDS.disc, 1);
    await w.cart.setQuantity(AHMAD, IDS.padSet, 1);
    const cart = await w.cart.setQuantity(AHMAD, IDS.battery, 1);
    expect(cart).toMatchObject({ itemCount: 3, subtotal: 249.97, shippingFee: 10, total: 259.97 });
    expect(cart.items.map((l) => l.product.name)).toEqual([
      'Brake Disc (Front)',
      'Brake Pads (Set)',
      'Car Battery 12V 70Ah',
    ]);
  });

  it('ships free from the threshold', () => {
    expect(buildCart([], SETTINGS).shippingFee).toBe(0);
    const line = (total: number) => ({ product: {} as never, quantity: 1, lineTotal: total });
    expect(buildCart([line(499.99)], SETTINGS).shippingFee).toBe(10);
    expect(buildCart([line(500)], SETTINGS).shippingFee).toBe(0);
  });

  it('refuses more than the stock, inactive products and silly quantities', async () => {
    const w = world();
    await expectDomainError(w.cart.setQuantity(AHMAD, IDS.alternator, 3), 'conflict', /Only 2/);
    await expectDomainError(w.cart.setQuantity(AHMAD, IDS.hidden, 1), 'not_found');
    await expectDomainError(w.cart.setQuantity(AHMAD, IDS.disc, 0), 'validation_failed');
    await expectDomainError(w.cart.setQuantity(AHMAD, IDS.disc, 100), 'validation_failed');
  });

  it('updates, removes and clears lines', async () => {
    const w = world();
    await w.cart.setQuantity(AHMAD, IDS.disc, 1);
    expect((await w.cart.setQuantity(AHMAD, IDS.disc, 3)).itemCount).toBe(3);
    expect((await w.cart.remove(AHMAD, IDS.disc)).items).toHaveLength(0);
    await w.cart.setQuantity(AHMAD, IDS.disc, 1);
    expect((await w.cart.clear(AHMAD)).total).toBe(0);
  });
});

describe('addresses', () => {
  it('the first address is the default; choosing another moves the default', async () => {
    const w = world();
    const home = await w.addresses.create(AHMAD, HOME_ADDRESS);
    expect(home.isDefault).toBe(true);
    const work = await w.addresses.create(AHMAD, {
      ...HOME_ADDRESS,
      label: 'Work',
      isDefault: true,
    });
    expect(work.isDefault).toBe(true);
    expect((await w.addresses.list(AHMAD)).map((a) => [a.label, a.isDefault])).toEqual([
      ['Work', true],
      ['Home', false],
    ]);
    await w.addresses.remove(AHMAD, work.id);
    expect((await w.addresses.list(AHMAD))[0]).toMatchObject({ label: 'Home', isDefault: true });
  });

  it('checks phone numbers and ownership', async () => {
    const w = world();
    await expectDomainError(
      w.addresses.create(AHMAD, { ...HOME_ADDRESS, phone: 'call me' }),
      'validation_failed',
    );
    const a = await w.addresses.create(AHMAD, HOME_ADDRESS);
    await expectDomainError(w.addresses.update(SARA, a.id, { city: 'Duhok' }), 'not_found');
    expect((await w.addresses.update(AHMAD, a.id, { city: 'Duhok' })).city).toBe('Duhok');
  });
});

describe('profile and wishlist', () => {
  it('updates the name and phone', async () => {
    const w = world();
    expect(
      await w.profile.update(AHMAD, { fullName: ' Ahmad A. ', phone: '+964 750 123 4567' }),
    ).toMatchObject({
      fullName: 'Ahmad A.',
      phone: '+964 750 123 4567',
    });
    await expectDomainError(w.profile.update(AHMAD, { fullName: '  ' }), 'validation_failed');
    await expectDomainError(w.profile.update(AHMAD, { phone: '12' }), 'validation_failed');
  });

  it('lists saved products newest first and hides deactivated ones', async () => {
    const w = world();
    await w.wishlist.add(AHMAD, IDS.disc);
    await w.wishlist.add(AHMAD, IDS.battery);
    w.repos.products.items.get(IDS.disc)!.isActive = false;
    const list = await w.wishlist.list(AHMAD);
    expect(list.map((p) => [p.name, p.isFavorite])).toEqual([['Car Battery 12V 70Ah', true]]);
    await expectDomainError(w.wishlist.add(AHMAD, IDS.hidden), 'not_found');
  });
});

describe('orders', () => {
  async function checkout(w: ReturnType<typeof world>) {
    const address = await w.addresses.create(AHMAD, HOME_ADDRESS);
    await w.cart.setQuantity(AHMAD, IDS.disc, 1);
    await w.cart.setQuantity(AHMAD, IDS.padSet, 1);
    await w.cart.setQuantity(AHMAD, IDS.battery, 1);
    return w.myOrders.place(AHMAD, {
      addressId: address.id,
      paymentMethod: 'cash_on_delivery',
      notes: ' ',
    });
  }

  it('places the cart as an order, notifies, and hides staff-only fields', async () => {
    const w = world();
    const order = await checkout(w);
    expect(order).toMatchObject({ status: 'placed', total: 259.97, itemCount: 3, notes: null });
    expect(order).not.toHaveProperty('customer');
    expect(order.events.map((e) => e.status)).toEqual(['placed']);
    expect((await w.cart.get(AHMAD)).items).toHaveLength(0);
    expect(w.repos.notifications.items.map((n) => n.title)).toEqual(['Order placed']);
  });

  it('only cash on delivery is live', async () => {
    const w = world();
    const address = await w.addresses.create(AHMAD, HOME_ADDRESS);
    await expectDomainError(
      w.myOrders.place(AHMAD, { addressId: address.id, paymentMethod: 'card' }),
      'validation_failed',
      /cash on delivery/,
    );
  });

  it("someone else's order is not found", async () => {
    const w = world();
    const order = await checkout(w);
    await expectDomainError(w.myOrders.get(SARA, order.id), 'not_found');
    await expectDomainError(w.myOrders.cancel(SARA, order.id), 'not_found');
  });

  it('staff move orders one step at a time and the customer is told', async () => {
    const w = world();
    const order = await checkout(w);
    await expectDomainError(w.staffOrders.setStatus(STAFF, order.id, 'delivered'), 'conflict');
    await w.staffOrders.setStatus(STAFF, order.id, 'processing', 'Packed');
    await expectDomainError(w.myOrders.cancel(AHMAD, order.id), 'conflict', /being prepared/);
    await w.staffOrders.setStatus(STAFF, order.id, 'shipped');
    const delivered = await w.staffOrders.setStatus(STAFF, order.id, 'delivered');
    expect(delivered).toMatchObject({ status: 'delivered', paymentStatus: 'paid' });
    expect(delivered.customer).toMatchObject({ fullName: 'Ahmad Ali' });
    expect(delivered.events.map((e) => e.status)).toEqual([
      'placed',
      'processing',
      'shipped',
      'delivered',
    ]);
    expect(w.repos.notifications.items.map((n) => n.title)).toEqual([
      'Order placed',
      'Order processing',
      'Order shipped',
      'Order delivered',
    ]);
  });

  it('a customer can cancel a placed order and the stock returns', async () => {
    const w = world();
    const before = w.repos.products.items.get(IDS.disc)!.stock;
    const order = await checkout(w);
    expect(w.repos.products.items.get(IDS.disc)!.stock).toBe(before - 1);
    const cancelled = await w.myOrders.cancel(AHMAD, order.id);
    expect(cancelled.status).toBe('cancelled');
    expect(w.repos.products.items.get(IDS.disc)!.stock).toBe(before);
  });

  it('lists my orders by status', async () => {
    const w = world();
    await checkout(w);
    expect((await w.myOrders.list(AHMAD, {})).total).toBe(1);
    expect((await w.myOrders.list(AHMAD, { status: 'delivered' })).total).toBe(0);
    expect((await w.myOrders.list(SARA, {})).total).toBe(0);
  });
});
