// Must stay the first import: sets the environment before AppModule is loaded.
import { E2E_ISSUER as ISSUER, E2E_SECRET as SECRET } from './e2e-env';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SignJWT } from 'jose';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { buildOpenApiDocument, configureApp } from '../src/bootstrap/configure-app';
import { IMAGE_STORE } from '../src/core/domain/image-store';
import { SUPABASE_ADMIN } from '../src/infrastructure/supabase/supabase.module';
import {
  ACCOUNT_DELETER,
  ADDRESS_REPOSITORY,
  PROFILE_REPOSITORY,
  WISHLIST_REPOSITORY,
} from '../src/modules/account/domain/account';
import { CUSTOMER_REPOSITORY, DASHBOARD_REPOSITORY } from '../src/modules/admin/domain/admin';
import { USER_ROLE_REPOSITORY } from '../src/modules/auth/domain/ports';
import {
  BANNER_REPOSITORY,
  CATEGORY_REPOSITORY,
  CLOCK,
  PRODUCT_REPOSITORY,
  SETTINGS_REPOSITORY,
} from '../src/modules/catalog/domain/ports';
import { CART_REPOSITORY } from '../src/modules/cart/domain/cart';
import {
  NOTIFICATION_REPOSITORY,
  NOTIFIER,
} from '../src/modules/notifications/domain/notification';
import { ORDER_REPOSITORY } from '../src/modules/orders/domain/order';
import { REVIEW_REPOSITORY } from '../src/modules/reviews/domain/review';
import { FakeDashboardStats, InMemoryCustomers } from './fakes/in-memory';
import { AHMAD, BOSS, HOME_ADDRESS, IDS, SARA, STAFF, world } from './fakes/world';

const token = (sub: string) =>
  new SignJWT({ email: `${sub.slice(0, 4)}@test.dev` })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(sub)
    .setIssuer(ISSUER)
    .setAudience('authenticated')
    .setExpirationTime('1h')
    .sign(new TextEncoder().encode(SECRET));

// Boots the real app (guards, pipes, error filter, rate limits) on in-memory repositories.
describe('MartNal API (e2e)', () => {
  let app: INestApplication;
  const w = world();
  const r = w.repos;
  const http = () => request(app.getHttpServer());
  const as = async (id: string) => `Bearer ${await token(id)}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SUPABASE_ADMIN)
      .useValue({ from: () => ({ select: () => ({ limit: async () => ({ error: null }) }) }) })
      .overrideProvider(USER_ROLE_REPOSITORY)
      .useValue({
        findRole: async (id: string) => r.profiles.items.get(id)?.role ?? null,
        suspendedUntil: async (id: string) => {
          const until = r.profiles.items.get(id)?.suspendedUntil;
          return until ? new Date(until) : null;
        },
      })
      .overrideProvider(CLOCK)
      .useValue(w.clock)
      .overrideProvider(PRODUCT_REPOSITORY)
      .useValue(r.products)
      .overrideProvider(CATEGORY_REPOSITORY)
      .useValue(r.categories)
      .overrideProvider(BANNER_REPOSITORY)
      .useValue(r.banners)
      .overrideProvider(SETTINGS_REPOSITORY)
      .useValue(r.settings)
      .overrideProvider(IMAGE_STORE)
      .useValue(r.images)
      .overrideProvider(WISHLIST_REPOSITORY)
      .useValue(r.wishlist)
      .overrideProvider(CART_REPOSITORY)
      .useValue(r.cart)
      .overrideProvider(PROFILE_REPOSITORY)
      .useValue(r.profiles)
      .overrideProvider(ACCOUNT_DELETER)
      .useValue(r.profiles)
      .overrideProvider(ADDRESS_REPOSITORY)
      .useValue(r.addresses)
      .overrideProvider(ORDER_REPOSITORY)
      .useValue(r.orders)
      .overrideProvider(NOTIFICATION_REPOSITORY)
      .useValue(r.notifications)
      .overrideProvider(NOTIFIER)
      .useValue(r.notifications)
      .overrideProvider(REVIEW_REPOSITORY)
      .useValue(r.reviews)
      .overrideProvider(DASHBOARD_REPOSITORY)
      .useValue(new FakeDashboardStats(r.orders))
      .overrideProvider(CUSTOMER_REPOSITORY)
      .useValue(new InMemoryCustomers(r.profiles))
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /health is public and tags the response with a request id', async () => {
    const res = await http().get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', dependencies: { database: 'ok' } });
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('browsing is public', async () => {
    const home = await http().get('/api/v1/catalog/home').expect(200);
    expect(home.body.categories.map((c: { name: string }) => c.name)).toEqual([
      'Batteries',
      'Brake System',
    ]);
    const list = await http()
      .get('/api/v1/products?category=brake-system&sort=price_asc')
      .expect(200);
    expect(list.body).toMatchObject({ total: 2, page: 1, limit: 20 });
    expect(list.body.items[0]).toMatchObject({
      name: 'Brake Pads (Set)',
      discountPercent: 20,
      isFavorite: false,
    });
    await http().get('/api/v1/settings/store').expect(200, {
      currency: 'USD',
      shippingFee: 10,
      freeShippingThreshold: 500,
      deliveryMinDays: 2,
      deliveryMaxDays: 3,
      supportPhone: null,
      supportEmail: null,
    });
  });

  it('bad input is a 400 with the list of problems', async () => {
    const res = await http().get('/api/v1/products?sort=cheapest&limit=1000').expect(400);
    expect(res.body.code).toBe('validation_failed');
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.stringMatching(/sort/), expect.stringMatching(/limit/)]),
    );
    expect(res.body.requestId).toBeTruthy();
    await http().get('/api/v1/products/does-not-exist').expect(404);
  });

  it('signed-in routes need a valid token', async () => {
    expect((await http().get('/api/v1/me').expect(401)).body.code).toBe('unauthenticated');
    await http().get('/api/v1/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
    const me = await http()
      .get('/api/v1/me')
      .set('Authorization', await as(AHMAD))
      .expect(200);
    expect(me.body).toMatchObject({ id: AHMAD, fullName: 'Ahmad Ali', role: 'customer' });
  });

  let orderId = '';

  it('shopper flow: wishlist → address → cart → order', async () => {
    const auth = await as(AHMAD);
    await http().put(`/api/v1/me/wishlist/${IDS.disc}`).set('Authorization', auth).expect(204);
    expect(
      (await http().get(`/api/v1/products/${IDS.disc}`).set('Authorization', auth)).body.isFavorite,
    ).toBe(true);

    const address = await http()
      .post('/api/v1/me/addresses')
      .set('Authorization', auth)
      .send(HOME_ADDRESS)
      .expect(201);
    expect(address.body.isDefault).toBe(true);

    for (const id of [IDS.disc, IDS.padSet, IDS.battery]) {
      await http()
        .put(`/api/v1/me/cart/items/${id}`)
        .set('Authorization', auth)
        .send({ quantity: 1 })
        .expect(200);
    }
    const tooMany = await http()
      .put(`/api/v1/me/cart/items/${IDS.alternator}`)
      .set('Authorization', auth)
      .send({ quantity: 5 })
      .expect(409);
    expect(tooMany.body).toMatchObject({ code: 'conflict', details: { available: 2 } });

    const cart = await http().get('/api/v1/me/cart').set('Authorization', auth).expect(200);
    expect(cart.body).toMatchObject({
      itemCount: 3,
      subtotal: 249.97,
      shippingFee: 10,
      total: 259.97,
    });

    await http()
      .post('/api/v1/me/orders')
      .set('Authorization', auth)
      .send({ addressId: address.body.id, paymentMethod: 'cash_on_delivery', coupon: 'FREE' })
      .expect(400);
    const order = await http()
      .post('/api/v1/me/orders')
      .set('Authorization', auth)
      .send({ addressId: address.body.id, paymentMethod: 'cash_on_delivery', notes: 'Call first' })
      .expect(201);
    expect(order.body).toMatchObject({ status: 'placed', total: 259.97, notes: 'Call first' });
    expect(order.body.number).toMatch(/^MN\d{6}-\d{4}$/);
    orderId = order.body.id;

    const notes = await http()
      .get('/api/v1/me/notifications')
      .set('Authorization', auth)
      .expect(200);
    expect(notes.body).toMatchObject({ unreadCount: 1, items: [{ title: 'Order placed' }] });
  });

  it("customers cannot reach admin routes or other people's orders", async () => {
    const sara = await as(SARA);
    expect(
      (await http().get('/api/v1/admin/orders').set('Authorization', sara).expect(403)).body.code,
    ).toBe('forbidden');
    await http().get(`/api/v1/me/orders/${orderId}`).set('Authorization', sara).expect(404);
  });

  it('staff work the order; the customer tracks it', async () => {
    const staff = await as(STAFF);
    const list = await http()
      .get('/api/v1/admin/orders?q=MN')
      .set('Authorization', staff)
      .expect(200);
    expect(list.body.items[0]).toMatchObject({ id: orderId, customer: { fullName: 'Ahmad Ali' } });
    await http()
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', staff)
      .send({ status: 'shipped' })
      .expect(409);
    await http()
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', staff)
      .send({ status: 'processing', note: 'Packed' })
      .expect(200);
    const mine = await http()
      .get(`/api/v1/me/orders/${orderId}`)
      .set('Authorization', await as(AHMAD))
      .expect(200);
    expect(mine.body.events.map((e: { status: string }) => e.status)).toEqual([
      'placed',
      'processing',
    ]);
    expect(mine.body.customer).toBeUndefined();
    const dashboard = await http()
      .get('/api/v1/admin/dashboard?days=7')
      .set('Authorization', staff)
      .expect(200);
    expect(dashboard.body.kpis.orders).toBe(1);
    expect(dashboard.body.revenueByDay).toHaveLength(7);
  });

  it('admin-only actions are refused to staff', async () => {
    const staff = await as(STAFF);
    await http()
      .delete(`/api/v1/admin/products/${IDS.battery}`)
      .set('Authorization', staff)
      .expect(403);
    await http()
      .patch('/api/v1/admin/settings')
      .set('Authorization', staff)
      .send({ shippingFee: 5 })
      .expect(403);
    await http()
      .post('/api/v1/admin/notifications')
      .set('Authorization', staff)
      .send({ title: 'Sale', body: 'Now' })
      .expect(403);
    await http()
      .patch('/api/v1/admin/settings')
      .set('Authorization', await as(BOSS))
      .send({ shippingFee: 5 })
      .expect(200);
  });

  it('product admin: create, validate, upload needs a file', async () => {
    const staff = await as(STAFF);
    const created = await http()
      .post('/api/v1/admin/products')
      .set('Authorization', staff)
      .send({
        name: 'Oil Filter',
        sku: 'FLT-OIL-01',
        categoryId: IDS.batteries,
        price: 9.99,
        stock: 300,
      })
      .expect(201);
    expect(created.body).toMatchObject({ slug: 'oil-filter', isActive: true, images: [] });
    const missing = await http()
      .post('/api/v1/admin/products')
      .set('Authorization', staff)
      .send({ sku: 'X', price: 1 })
      .expect(400);
    expect(missing.body.details).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/name/),
        expect.stringMatching(/categoryId/),
        expect.stringMatching(/stock/),
      ]),
    );
    await http()
      .patch(`/api/v1/admin/products/${created.body.id}`)
      .set('Authorization', staff)
      .send({ name: null })
      .expect(400);
    await http()
      .post(`/api/v1/admin/products/${created.body.id}/images`)
      .set('Authorization', staff)
      .expect(400);
    const withImage = await http()
      .post(`/api/v1/admin/products/${created.body.id}/images`)
      .set('Authorization', staff)
      .attach('file', Buffer.from('fake-image'), 'filter.jpg')
      .expect(201);
    expect(withImage.body.images).toHaveLength(1);
  });

  it('a suspended account can read but not order', async () => {
    r.profiles.items.get(SARA)!.suspendedUntil = new Date(Date.now() + 86_400_000).toISOString();
    const sara = await as(SARA);
    await http().get('/api/v1/me/cart').set('Authorization', sara).expect(200);
    const res = await http()
      .put(`/api/v1/me/cart/items/${IDS.disc}`)
      .set('Authorization', sara)
      .send({ quantity: 1 })
      .expect(403);
    expect(res.body.message).toMatch(/suspended/);
  });

  it('the OpenAPI document covers the storefront and the admin', () => {
    const paths = Object.keys(buildOpenApiDocument(app).paths);
    expect(paths).toEqual(
      expect.arrayContaining([
        '/api/v1/catalog/home',
        '/api/v1/me/orders',
        '/api/v1/admin/dashboard',
        '/api/v1/admin/products/{id}/images',
      ]),
    );
  });
});
