import {
  AddressUseCases,
  ProfileUseCases,
  WishlistUseCases,
} from '../../src/modules/account/application/account.use-cases';
import {
  CustomersUseCases,
  DashboardUseCase,
} from '../../src/modules/admin/application/admin.use-cases';
import {
  AdminBannersUseCases,
  AdminCategoriesUseCases,
  AdminProductsUseCases,
  UpdateSettingsUseCase,
} from '../../src/modules/catalog/application/admin-catalog.use-cases';
import { CatalogUseCases } from '../../src/modules/catalog/application/catalog.use-cases';
import { CartUseCases } from '../../src/modules/cart/application/cart.use-cases';
import { NotificationsUseCases } from '../../src/modules/notifications/application/notifications.use-cases';
import {
  CustomerOrdersUseCases,
  StaffOrdersUseCases,
} from '../../src/modules/orders/application/orders.use-cases';
import { ReviewsUseCases } from '../../src/modules/reviews/application/reviews.use-cases';
import {
  category,
  FakeDashboardStats,
  FakeImageStore,
  InMemoryAddresses,
  InMemoryBanners,
  InMemoryCart,
  InMemoryCategories,
  InMemoryCustomers,
  InMemoryNotifications,
  InMemoryOrders,
  InMemoryProducts,
  InMemoryProfiles,
  InMemoryReviews,
  InMemorySettings,
  InMemoryWishlist,
  product,
  profile,
  T0,
} from './in-memory';

export const AHMAD = '6f1c1b4e-3a0d-4c51-9a3e-2d5b8f0e7a11';
export const SARA = '7a2d2c5f-4b1e-4d62-8b4f-3e6c9f1f8b22';
export const STAFF = '8b3e3d60-5c2f-4e73-9c50-4f7d0a2a9c33';
export const BOSS = '9c4f4e71-6d30-4f84-8d61-508e1b3bad44';

export const IDS = {
  brakes: '11111111-0000-4000-8000-000000000001',
  pads: '11111111-0000-4000-8000-000000000002',
  discs: '11111111-0000-4000-8000-000000000003',
  batteries: '11111111-0000-4000-8000-000000000004',
  disc: '22222222-0000-4000-8000-000000000001',
  padSet: '22222222-0000-4000-8000-000000000002',
  battery: '22222222-0000-4000-8000-000000000003',
  hidden: '22222222-0000-4000-8000-000000000004',
  alternator: '22222222-0000-4000-8000-000000000005',
};

/** Every use case wired to in-memory fakes, with the catalog from the designs. */
export function world(now: Date = new Date('2026-12-07T10:00:00Z')) {
  const clock = () => now;
  const products = new InMemoryProducts();
  const categories = new InMemoryCategories(products);
  const banners = new InMemoryBanners();
  const settings = new InMemorySettings();
  const images = new FakeImageStore();
  const wishlist = new InMemoryWishlist();
  products.wishlist = wishlist;
  const cart = new InMemoryCart();
  const profiles = new InMemoryProfiles();
  const addresses = new InMemoryAddresses();
  const orders = new InMemoryOrders(cart, products, addresses, profiles, settings);
  profiles.orders = orders;
  const notifications = new InMemoryNotifications();
  notifications.customers = () =>
    [...profiles.items.values()].filter((p) => p.role === 'customer').map((p) => p.id);
  const reviews = new InMemoryReviews();

  categories.add(
    category({ id: IDS.brakes, name: 'Brake System', icon: 'brakes', sortOrder: 2 }),
    category({ id: IDS.discs, name: 'Disc', parentId: IDS.brakes, sortOrder: 1 }),
    category({ id: IDS.pads, name: 'Pads', parentId: IDS.brakes, sortOrder: 2 }),
    category({ id: IDS.batteries, name: 'Batteries', icon: 'battery', sortOrder: 1 }),
  );
  products.add(
    product({
      id: IDS.disc,
      name: 'Brake Disc (Front)',
      categoryId: IDS.discs,
      price: 79.99,
      compareAtPrice: 99.99,
      stock: 42,
      isFeatured: true,
      soldCount: 30,
    }),
    product({
      id: IDS.padSet,
      name: 'Brake Pads (Set)',
      categoryId: IDS.pads,
      price: 39.99,
      compareAtPrice: 49.99,
      stock: 120,
      soldCount: 50,
    }),
    product({
      id: IDS.battery,
      name: 'Car Battery 12V 70Ah',
      categoryId: IDS.batteries,
      price: 129.99,
      stock: 35,
      isFeatured: true,
      createdAt: new Date('2026-12-01T00:00:00Z'),
    }),
    product({
      id: IDS.hidden,
      name: 'Old Radiator',
      categoryId: IDS.batteries,
      price: 20,
      isActive: false,
    }),
    product({
      id: IDS.alternator,
      name: 'Alternator',
      categoryId: IDS.batteries,
      price: 219.99,
      stock: 2,
      createdAt: T0,
    }),
  );
  profiles.add(
    profile({ id: AHMAD, fullName: 'Ahmad Ali' }),
    profile({ id: SARA, fullName: 'Sara Omar' }),
    profile({ id: STAFF, fullName: 'Store Staff', role: 'staff' }),
    profile({ id: BOSS, fullName: 'The Boss', role: 'super_admin' }),
  );

  const catalog = new CatalogUseCases(products, categories, banners, settings, clock);
  return {
    now,
    clock,
    repos: {
      products,
      categories,
      banners,
      settings,
      images,
      wishlist,
      cart,
      profiles,
      addresses,
      orders,
      notifications,
      reviews,
    },
    catalog,
    adminProducts: new AdminProductsUseCases(products, categories, images, catalog, clock),
    adminCategories: new AdminCategoriesUseCases(categories, images, catalog),
    adminBanners: new AdminBannersUseCases(banners, images),
    updateSettings: new UpdateSettingsUseCase(settings),
    profile: new ProfileUseCases(profiles, profiles),
    addresses: new AddressUseCases(addresses),
    wishlist: new WishlistUseCases(wishlist, products, clock),
    cart: new CartUseCases(cart, products, settings, clock),
    myOrders: new CustomerOrdersUseCases(orders, notifications),
    staffOrders: new StaffOrdersUseCases(orders, notifications),
    notifications: new NotificationsUseCases(notifications),
    reviews: new ReviewsUseCases(reviews, products),
    dashboard: new DashboardUseCase(new FakeDashboardStats(orders), orders, products, clock),
    customers: new CustomersUseCases(new InMemoryCustomers(profiles), addresses, orders),
  };
}

export const HOME_ADDRESS = {
  label: 'Home',
  recipientName: 'Ahmad Ali',
  phone: '0750 123 4567',
  city: 'Erbil',
  area: '44001',
  street: null,
  details: null,
  postalCode: null,
  isDefault: false,
};

export async function expectDomainError(promise: Promise<unknown>, code: string, message?: RegExp) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeTruthy();
  expect((error as { code?: string }).code).toBe(code);
  if (message) expect((error as Error).message).toMatch(message);
}
