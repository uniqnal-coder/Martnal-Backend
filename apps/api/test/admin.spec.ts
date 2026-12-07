import type { AuthUser } from '../src/modules/auth/domain/auth-user';
import { changePercent } from '../src/modules/admin/domain/admin';
import { publicName } from '../src/modules/reviews/infrastructure/supabase-review.repository';
import {
  AHMAD,
  BOSS,
  expectDomainError,
  HOME_ADDRESS,
  IDS,
  SARA,
  STAFF,
  world,
} from './fakes/world';

const staff: AuthUser = { id: STAFF, email: null, role: 'staff' };
const boss: AuthUser = { id: BOSS, email: null, role: 'super_admin' };

describe('dashboard', () => {
  it('computes change against the previous period', () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(10, 0)).toBe(100);
    expect(changePercent(0, 0)).toBe(0);
  });

  it('adds recent orders and products that need restocking', async () => {
    const w = world();
    const address = await w.addresses.create(AHMAD, HOME_ADDRESS);
    await w.cart.setQuantity(AHMAD, IDS.battery, 2);
    await w.myOrders.place(AHMAD, { addressId: address.id, paymentMethod: 'cash_on_delivery' });
    const d = await w.dashboard.execute(30);
    expect(d.kpis).toMatchObject({
      orders: 1,
      revenue: 269.98,
      averageOrderValue: 269.98,
      pendingOrders: 1,
    });
    expect(d.recentOrders[0]!.customer?.fullName).toBe('Ahmad Ali');
    expect(d.lowStock.map((p) => p.name)).toEqual(['Alternator']);
    await expectDomainError(w.dashboard.execute(0), 'validation_failed');
  });
});

describe('customers', () => {
  it('staff set membership and suspensions of customers', async () => {
    const w = world();
    const until = new Date(Date.now() + 7 * 86_400_000);
    const updated = await w.customers.update(staff, AHMAD, {
      membership: 'premium',
      suspendedUntil: until,
    });
    expect(updated).toMatchObject({ membership: 'premium', suspendedUntil: until.toISOString() });
    expect(
      (await w.customers.update(staff, AHMAD, { suspendedUntil: null })).suspendedUntil,
    ).toBeNull();
    await expectDomainError(
      w.customers.update(staff, AHMAD, { suspendedUntil: new Date('2020-01-01') }),
      'validation_failed',
    );
  });

  it('only a super admin changes roles or staff accounts, never their own role', async () => {
    const w = world();
    await expectDomainError(w.customers.update(staff, SARA, { role: 'admin' }), 'forbidden');
    await expectDomainError(
      w.customers.update(staff, BOSS, { membership: 'premium' }),
      'forbidden',
    );
    await expectDomainError(w.customers.update(boss, BOSS, { role: 'customer' }), 'forbidden');
    expect((await w.customers.update(boss, SARA, { role: 'staff' })).role).toBe('staff');
  });

  it('shows a customer with addresses and orders', async () => {
    const w = world();
    const address = await w.addresses.create(AHMAD, HOME_ADDRESS);
    await w.cart.setQuantity(AHMAD, IDS.disc, 1);
    await w.myOrders.place(AHMAD, { addressId: address.id, paymentMethod: 'cash_on_delivery' });
    const c = await w.customers.get(AHMAD);
    expect(c).toMatchObject({ orderCount: 1, totalSpent: 89.99 });
    expect(c.addresses).toHaveLength(1);
    expect(c.recentOrders).toHaveLength(1);
    await expectDomainError(w.customers.get('00000000-0000-4000-8000-000000000000'), 'not_found');
  });
});

describe('reviews', () => {
  it('only buyers review; one review per product, updated on repost', async () => {
    const w = world();
    await expectDomainError(w.reviews.write(AHMAD, IDS.disc, 5, 'Great'), 'forbidden', /delivered/);
    w.repos.reviews.purchases.add(`${AHMAD}:${IDS.disc}`);
    await expectDomainError(w.reviews.write(AHMAD, IDS.disc, 6), 'validation_failed');
    const first = await w.reviews.write(AHMAD, IDS.disc, 4, ' Good ');
    expect(first).toMatchObject({ rating: 4, comment: 'Good' });
    expect(first).not.toHaveProperty('status');
    const again = await w.reviews.write(AHMAD, IDS.disc, 5, null);
    expect(again.id).toBe(first.id);
    expect((await w.reviews.forProduct(IDS.disc)).total).toBe(1);
    await w.reviews.moderate(first.id, 'hidden');
    expect((await w.reviews.forProduct(IDS.disc)).total).toBe(0);
    await expectDomainError(w.reviews.forProduct(IDS.hidden), 'not_found');
  });

  it('public names show the last initial only', () => {
    expect(publicName('Ahmad Ali Hassan')).toBe('Ahmad H.');
    expect(publicName('sara')).toBe('sara');
    expect(publicName('')).toBe('Customer');
  });
});

describe('notifications', () => {
  it('lists newest first with the unread count, and broadcasts to customers', async () => {
    const w = world();
    expect(await w.notifications.broadcast('Weekend sale', '20% off')).toEqual({ sent: 2 });
    const page = await w.notifications.list(AHMAD);
    expect(page).toMatchObject({ total: 1, unreadCount: 1 });
    await w.notifications.markAllRead(AHMAD);
    expect((await w.notifications.list(AHMAD)).unreadCount).toBe(0);
    await expectDomainError(w.notifications.broadcast(' ', 'x'), 'validation_failed');
  });
});
