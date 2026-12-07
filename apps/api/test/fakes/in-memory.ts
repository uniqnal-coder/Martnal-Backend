import { randomUUID } from 'node:crypto';
import { slugify } from '@martnal/shared';
import type {
  Membership,
  OrderStatus,
  Paged,
  PaymentMethod,
  PaymentStatus,
  ReviewStatus,
  Role,
} from '@martnal/shared';
import { DomainError } from '../../src/core/domain/domain-error';
import type { ImageStore, StoredImage } from '../../src/core/domain/image-store';
import { paged, type PageRequest } from '../../src/core/domain/paging';
import type {
  AccountDeleter,
  Address,
  AddressInput,
  AddressRepository,
  Profile,
  ProfilePatch,
  ProfileRepository,
  WishlistRepository,
} from '../../src/modules/account/domain/account';
import type {
  CustomerPatch,
  CustomerRepository,
  CustomerSummary,
  DashboardRepository,
  DashboardStats,
} from '../../src/modules/admin/domain/admin';
import type { BannerInput, BannerRecord } from '../../src/modules/catalog/domain/banner';
import type { CategoryInput, CategoryRecord } from '../../src/modules/catalog/domain/category';
import type {
  BannerRepository,
  CategoryRepository,
  ProductRepository,
  SettingsRepository,
} from '../../src/modules/catalog/domain/ports';
import type {
  ProductFilter,
  ProductImage,
  ProductInput,
  ProductPatch,
  ProductRecord,
} from '../../src/modules/catalog/domain/product';
import type { StoreSettings, StoreSettingsPatch } from '../../src/modules/catalog/domain/settings';
import { shippingFor } from '../../src/modules/catalog/domain/settings';
import type { CartLineRecord, CartRepository } from '../../src/modules/cart/domain/cart';
import type {
  NewNotification,
  Notification,
  NotificationPage,
  NotificationRepository,
  Notifier,
} from '../../src/modules/notifications/domain/notification';
import type {
  OrderFilter,
  OrderRecord,
  OrderRepository,
} from '../../src/modules/orders/domain/order';
import type { Review, ReviewRepository } from '../../src/modules/reviews/domain/review';

const page = <T>(all: T[], req: PageRequest): Paged<T> =>
  paged(all.slice(req.from, req.to + 1), all.length, req);

export const T0 = new Date('2026-12-01T10:00:00Z');

export function product(
  over: Partial<ProductRecord> & { id: string; name: string },
): ProductRecord {
  return {
    slug: slugify(over.name),
    sku: over.id.slice(0, 8).toUpperCase(),
    brand: null,
    categoryId: 'cat-brakes',
    description: '',
    price: 10,
    compareAtPrice: null,
    stock: 10,
    lowStockThreshold: 5,
    features: [],
    compatibleWith: [],
    isActive: true,
    isFeatured: false,
    imageUrl: null,
    rating: 0,
    ratingCount: 0,
    soldCount: 0,
    createdAt: T0,
    updatedAt: T0,
    ...over,
  };
}

export class InMemoryProducts implements ProductRepository {
  readonly items = new Map<string, ProductRecord>();
  readonly pictures = new Map<string, ProductImage[]>();
  readonly ordered = new Set<string>();
  wishlist: InMemoryWishlist | null = null;

  add(...records: ProductRecord[]): this {
    for (const r of records) this.items.set(r.id, { ...r });
    return this;
  }

  async list(f: ProductFilter, req: PageRequest): Promise<Paged<ProductRecord>> {
    let rows = [...this.items.values()];
    if (f.activeOnly) rows = rows.filter((r) => r.isActive);
    if (f.categoryIds) rows = rows.filter((r) => f.categoryIds!.includes(r.categoryId));
    if (f.q) rows = rows.filter((r) => r.name.toLowerCase().includes(f.q!.toLowerCase()));
    if (f.minPrice !== undefined) rows = rows.filter((r) => r.price >= f.minPrice!);
    if (f.maxPrice !== undefined) rows = rows.filter((r) => r.price <= f.maxPrice!);
    if (f.onSale)
      rows = rows.filter((r) => r.compareAtPrice !== null && r.compareAtPrice > r.price);
    if (f.featured) rows = rows.filter((r) => r.isFeatured);
    if (f.status === 'inactive') rows = rows.filter((r) => !r.isActive);
    if (f.status === 'active') rows = rows.filter((r) => r.isActive);
    if (f.status === 'out_of_stock') rows = rows.filter((r) => r.stock === 0);
    if (f.status === 'low_stock')
      rows = rows.filter((r) => r.stock > 0 && r.stock <= r.lowStockThreshold);
    const sorters: Record<string, (a: ProductRecord, b: ProductRecord) => number> = {
      popular: (a, b) => b.soldCount - a.soldCount,
      newest: (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      price_asc: (a, b) => a.price - b.price,
      price_desc: (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating,
    };
    rows.sort(sorters[f.sort]);
    return page(rows, req);
  }
  async findById(id: string) {
    return this.items.get(id) ?? null;
  }
  async findBySlug(slug: string) {
    return [...this.items.values()].find((p) => p.slug === slug) ?? null;
  }
  async findManyByIds(ids: string[]) {
    return ids.map((id) => this.items.get(id)).filter((p): p is ProductRecord => !!p);
  }
  async images(productId: string) {
    return [...(this.pictures.get(productId) ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  }
  async favoriteIds(userId: string, productIds: string[]) {
    const saved = new Set(await (this.wishlist?.productIds(userId) ?? Promise.resolve([])));
    return new Set(productIds.filter((id) => saved.has(id)));
  }
  async slugTaken(slug: string, exceptId?: string) {
    return [...this.items.values()].some((p) => p.slug === slug && p.id !== exceptId);
  }
  async create(input: ProductInput) {
    if ([...this.items.values()].some((p) => p.sku === input.sku)) {
      throw DomainError.conflict('A product with that SKU already exists');
    }
    const record = product({ ...input, id: randomUUID(), imageUrl: null });
    this.items.set(record.id, record);
    return record;
  }
  async update(id: string, patch: ProductPatch) {
    const current = this.items.get(id)!;
    const next = { ...current, ...patch, updatedAt: new Date() } as ProductRecord;
    this.items.set(id, next);
    return next;
  }
  async hasOrders(id: string) {
    return this.ordered.has(id);
  }
  async delete(id: string) {
    this.items.delete(id);
  }
  async addImage(productId: string, image: { url: string; path: string }) {
    const list = this.pictures.get(productId) ?? [];
    list.push({ id: randomUUID(), ...image, sortOrder: list.length });
    this.pictures.set(productId, list);
    this.refreshPrimary(productId);
  }
  async removeImage(productId: string, imageId: string) {
    const list = this.pictures.get(productId) ?? [];
    const found = list.find((i) => i.id === imageId) ?? null;
    this.pictures.set(
      productId,
      list.filter((i) => i.id !== imageId),
    );
    this.refreshPrimary(productId);
    return found;
  }
  async reorderImages(productId: string, imageIds: string[]) {
    const list = this.pictures.get(productId) ?? [];
    for (const img of list) img.sortOrder = imageIds.indexOf(img.id);
    this.refreshPrimary(productId);
  }
  private refreshPrimary(productId: string) {
    const first = [...(this.pictures.get(productId) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    )[0];
    const p = this.items.get(productId);
    if (p) p.imageUrl = first?.url ?? null;
  }
}

export function category(
  over: Partial<CategoryRecord> & { id: string; name: string },
): CategoryRecord {
  return {
    parentId: null,
    slug: slugify(over.name),
    description: null,
    icon: 'other',
    imageUrl: null,
    imagePath: null,
    sortOrder: 0,
    isActive: true,
    ...over,
  };
}

export class InMemoryCategories implements CategoryRepository {
  readonly items = new Map<string, CategoryRecord>();
  constructor(private readonly products: InMemoryProducts) {}

  add(...records: CategoryRecord[]): this {
    for (const r of records) this.items.set(r.id, { ...r });
    return this;
  }
  async all(includeInactive: boolean) {
    return [...this.items.values()].filter((c) => includeInactive || c.isActive);
  }
  async productCounts() {
    const counts = new Map<string, number>();
    for (const p of this.products.items.values()) {
      if (p.isActive) counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    }
    return counts;
  }
  async findById(id: string) {
    return this.items.get(id) ?? null;
  }
  async slugTaken(slug: string, exceptId?: string) {
    return [...this.items.values()].some((c) => c.slug === slug && c.id !== exceptId);
  }
  async create(input: CategoryInput) {
    const record = category({ ...input, id: randomUUID() });
    this.items.set(record.id, record);
    return record;
  }
  async update(id: string, patch: Partial<CategoryInput>) {
    const next = { ...this.items.get(id)!, ...patch };
    this.items.set(id, next);
    return next;
  }
  async setImage(id: string, image: { url: string; path: string } | null) {
    return this.update(id, {}).then(() => {
      const c = this.items.get(id)!;
      c.imageUrl = image?.url ?? null;
      c.imagePath = image?.path ?? null;
      return c;
    });
  }
  async hasProducts(id: string) {
    return [...this.products.items.values()].some((p) => p.categoryId === id);
  }
  async delete(id: string) {
    this.items.delete(id);
  }
}

export class InMemoryBanners implements BannerRepository {
  readonly items = new Map<string, BannerRecord>();
  async all() {
    return [...this.items.values()];
  }
  async findById(id: string) {
    return this.items.get(id) ?? null;
  }
  async create(input: BannerInput) {
    const record: BannerRecord = { ...input, id: randomUUID(), imageUrl: null, imagePath: null };
    this.items.set(record.id, record);
    return record;
  }
  async update(id: string, patch: Partial<BannerInput>) {
    const next = { ...this.items.get(id)!, ...patch };
    this.items.set(id, next);
    return next;
  }
  async setImage(id: string, image: { url: string; path: string } | null) {
    const next = {
      ...this.items.get(id)!,
      imageUrl: image?.url ?? null,
      imagePath: image?.path ?? null,
    };
    this.items.set(id, next);
    return next;
  }
  async delete(id: string) {
    this.items.delete(id);
  }
}

export const SETTINGS: StoreSettings = {
  currency: 'USD',
  shippingFee: 10,
  freeShippingThreshold: 500,
  deliveryMinDays: 2,
  deliveryMaxDays: 3,
  supportPhone: null,
  supportEmail: null,
};

export class InMemorySettings implements SettingsRepository {
  value: StoreSettings = { ...SETTINGS };
  async get() {
    return this.value;
  }
  async update(patch: StoreSettingsPatch) {
    this.value = { ...this.value, ...patch };
    return this.value;
  }
}

export class FakeImageStore implements ImageStore {
  readonly removed: string[] = [];
  private n = 0;
  async save(folder: string, bytes: Buffer): Promise<StoredImage> {
    if (bytes.length === 0) throw DomainError.invalid('The file is empty');
    this.n++;
    return { url: `https://cdn.test/${folder}/${this.n}.webp`, path: `${folder}/${this.n}.webp` };
  }
  async remove(paths: string[]) {
    this.removed.push(...paths);
  }
}

export class InMemoryWishlist implements WishlistRepository {
  readonly items = new Map<string, string[]>();
  async productIds(userId: string) {
    return [...(this.items.get(userId) ?? [])];
  }
  async add(userId: string, productId: string) {
    const list = (this.items.get(userId) ?? []).filter((id) => id !== productId);
    this.items.set(userId, [productId, ...list]);
  }
  async remove(userId: string, productId: string) {
    this.items.set(
      userId,
      (this.items.get(userId) ?? []).filter((id) => id !== productId),
    );
  }
}

export class InMemoryCart implements CartRepository {
  readonly items = new Map<string, CartLineRecord[]>();
  async lines(userId: string) {
    return [...(this.items.get(userId) ?? [])];
  }
  async setQuantity(userId: string, productId: string, quantity: number) {
    const list = this.items.get(userId) ?? [];
    const line = list.find((l) => l.productId === productId);
    if (line) line.quantity = quantity;
    else list.push({ productId, quantity });
    this.items.set(userId, list);
  }
  async remove(userId: string, productId: string) {
    this.items.set(
      userId,
      (this.items.get(userId) ?? []).filter((l) => l.productId !== productId),
    );
  }
  async clear(userId: string) {
    this.items.set(userId, []);
  }
}

export function profile(over: Partial<Profile> & { id: string }): Profile {
  return {
    email: `${over.id.slice(0, 4)}@test.dev`,
    fullName: 'Ahmad Ali',
    phone: null,
    avatarUrl: null,
    role: 'customer',
    membership: 'standard',
    suspendedUntil: null,
    createdAt: T0.toISOString(),
    ...over,
  };
}

export class InMemoryProfiles implements ProfileRepository, AccountDeleter {
  readonly items = new Map<string, Profile>();
  orders: InMemoryOrders | null = null;

  add(...profiles: Profile[]): this {
    for (const p of profiles) this.items.set(p.id, { ...p });
    return this;
  }
  async findById(id: string): Promise<(Profile & CustomerSummary) | null> {
    const p = this.items.get(id);
    if (!p) return null;
    const mine = [...(this.orders?.items.values() ?? [])].filter(
      (o) => o.userId === id && o.status !== 'cancelled',
    );
    return {
      ...p,
      orderCount: mine.length,
      totalSpent: mine.reduce((s, o) => s + o.total, 0),
      lastOrderAt: mine.at(-1)?.placedAt ?? null,
    };
  }
  async update(id: string, patch: ProfilePatch | CustomerPatch) {
    const current = this.items.get(id)!;
    const next: Profile = { ...current };
    if ('fullName' in patch && patch.fullName !== undefined) next.fullName = patch.fullName;
    if ('phone' in patch && patch.phone !== undefined) next.phone = patch.phone;
    if ('membership' in patch && patch.membership !== undefined)
      next.membership = patch.membership as Membership;
    if ('role' in patch && patch.role !== undefined) next.role = patch.role as Role;
    if ('suspendedUntil' in patch && patch.suspendedUntil !== undefined) {
      next.suspendedUntil = patch.suspendedUntil?.toISOString() ?? null;
    }
    this.items.set(id, next);
    return next;
  }
  async list(filter: { q?: string; role?: Role }, req: PageRequest) {
    const all = await Promise.all(
      [...this.items.values()]
        .filter((p) => !filter.role || p.role === filter.role)
        .filter((p) => !filter.q || p.fullName.toLowerCase().includes(filter.q.toLowerCase()))
        .map((p) => this.findById(p.id)),
    );
    return page(
      all.filter((c): c is Profile & CustomerSummary => !!c),
      req,
    );
  }
  async delete(userId: string) {
    this.items.delete(userId);
  }
}

/** The admin view of the same profiles. */
export class InMemoryCustomers implements CustomerRepository {
  constructor(private readonly profiles: InMemoryProfiles) {}
  list(filter: { q?: string; role?: Role }, req: PageRequest) {
    return this.profiles.list(filter, req);
  }
  findById(id: string) {
    return this.profiles.findById(id);
  }
  async update(id: string, patch: CustomerPatch) {
    await this.profiles.update(id, patch);
  }
}

export class InMemoryAddresses implements AddressRepository {
  readonly items: (Address & { userId: string })[] = [];
  async list(userId: string) {
    return this.items
      .filter((a) => a.userId === userId)
      .sort(
        (a, b) =>
          Number(b.isDefault) - Number(a.isDefault) || b.createdAt.localeCompare(a.createdAt),
      )
      .map(({ userId: _u, ...a }) => a);
  }
  async findById(userId: string, id: string) {
    const a = this.items.find((x) => x.userId === userId && x.id === id);
    if (!a) return null;
    const { userId: _u, ...rest } = a;
    return rest;
  }
  async count(userId: string) {
    return this.items.filter((a) => a.userId === userId).length;
  }
  async create(userId: string, input: AddressInput) {
    const a = {
      ...input,
      id: randomUUID(),
      createdAt: new Date(Date.now() + this.items.length).toISOString(),
      userId,
    };
    this.items.push(a);
    return (await this.findById(userId, a.id))!;
  }
  async update(userId: string, id: string, patch: Partial<AddressInput>) {
    const a = this.items.find((x) => x.userId === userId && x.id === id)!;
    Object.assign(a, patch);
    return (await this.findById(userId, id))!;
  }
  async makeDefault(userId: string, id: string) {
    for (const a of this.items) if (a.userId === userId) a.isDefault = a.id === id;
  }
  async delete(userId: string, id: string) {
    const i = this.items.findIndex((x) => x.userId === userId && x.id === id);
    if (i >= 0) this.items.splice(i, 1);
  }
}

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  placed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/** Mirrors the place_order / set_order_status SQL functions (tested for real in pnpm test:db). */
export class InMemoryOrders implements OrderRepository {
  readonly items = new Map<string, OrderRecord>();
  private seq = 0;

  constructor(
    private readonly cart: InMemoryCart,
    private readonly products: InMemoryProducts,
    private readonly addresses: InMemoryAddresses,
    private readonly profiles: InMemoryProfiles,
    private readonly settings: InMemorySettings,
  ) {}

  async place(userId: string, addressId: string, method: PaymentMethod, notes: string | null) {
    const address = await this.addresses.findById(userId, addressId);
    if (!address) throw DomainError.notFound('That address was not found');
    const lines = await this.cart.lines(userId);
    if (lines.length === 0) throw DomainError.conflict('Your cart is empty');
    for (const l of lines) {
      const p = this.products.items.get(l.productId);
      if (!p || !p.isActive || p.stock < l.quantity) {
        throw DomainError.conflict(`${p?.name ?? 'An item'} is out of stock`);
      }
    }
    const items = lines.map((l) => {
      const p = this.products.items.get(l.productId)!;
      p.stock -= l.quantity;
      p.soldCount += l.quantity;
      this.products.ordered.add(p.id);
      return {
        id: randomUUID(),
        productId: p.id,
        name: p.name,
        sku: p.sku,
        imageUrl: p.imageUrl,
        unitPrice: p.price,
        quantity: l.quantity,
        lineTotal: Math.round(p.price * l.quantity * 100) / 100,
      };
    });
    const subtotal = Math.round(items.reduce((s, i) => s + i.lineTotal, 0) * 100) / 100;
    const s = await this.settings.get();
    const shippingFee = shippingFor(subtotal, s);
    const who = this.profiles.items.get(userId);
    const now = new Date().toISOString();
    const order: OrderRecord = {
      id: randomUUID(),
      number: `MN261207-${String(++this.seq).padStart(4, '0')}`,
      userId,
      status: 'placed',
      paymentMethod: method,
      paymentStatus: 'pending',
      subtotal,
      discount: 0,
      shippingFee,
      total: Math.round((subtotal + shippingFee) * 100) / 100,
      currency: 'USD',
      itemCount: items.reduce((n, i) => n + i.quantity, 0),
      shippingAddress: { ...address },
      notes,
      estimatedDelivery: { minDays: s.deliveryMinDays, maxDays: s.deliveryMaxDays },
      items,
      events: [{ status: 'placed', note: null, createdAt: now }],
      placedAt: now,
      updatedAt: now,
      customer: {
        id: userId,
        fullName: who?.fullName ?? '',
        email: who?.email ?? null,
        phone: who?.phone ?? null,
      },
    };
    this.items.set(order.id, order);
    await this.cart.clear(userId);
    return order.id;
  }
  async findById(id: string) {
    const o = this.items.get(id);
    return o ? structuredClone(o) : null;
  }
  async list(f: OrderFilter, req: PageRequest) {
    const all = [...this.items.values()]
      .filter((o) => !f.userId || o.userId === f.userId)
      .filter((o) => !f.status || o.status === f.status)
      .filter((o) => !f.q || o.number.includes(f.q) || o.customer.fullName.includes(f.q))
      .reverse();
    return page(
      all.map((o) => structuredClone(o)),
      req,
    );
  }
  async setStatus(
    id: string,
    status: OrderStatus,
    actorId: string,
    note: string | null,
    asCustomer: boolean,
  ) {
    const o = this.items.get(id);
    if (!o || (asCustomer && o.userId !== actorId)) throw DomainError.notFound('Order not found');
    const allowed = asCustomer
      ? o.status === 'placed' && status === 'cancelled'
      : NEXT[o.status].includes(status);
    if (!allowed) throw DomainError.conflict('The order cannot move to that status');
    if (status === 'cancelled') {
      for (const i of o.items) {
        const p = i.productId ? this.products.items.get(i.productId) : undefined;
        if (p) p.stock += i.quantity;
      }
    }
    if (status === 'delivered' && o.paymentMethod === 'cash_on_delivery') o.paymentStatus = 'paid';
    o.status = status;
    o.events.push({ status, note, createdAt: new Date().toISOString() });
  }
  async setPaymentStatus(id: string, status: PaymentStatus) {
    this.items.get(id)!.paymentStatus = status;
  }
}

export class InMemoryNotifications implements NotificationRepository, Notifier {
  readonly items: (Notification & { userId: string })[] = [];
  customers: () => string[] = () => [];

  async list(userId: string, req: PageRequest): Promise<NotificationPage> {
    const mine = this.items.filter((n) => n.userId === userId).reverse();
    return { ...page(mine, req), unreadCount: mine.filter((n) => !n.readAt).length };
  }
  async markRead(userId: string, id: string) {
    const n = this.items.find((x) => x.userId === userId && x.id === id);
    if (n) n.readAt = new Date().toISOString();
  }
  async markAllRead(userId: string) {
    for (const n of this.items) if (n.userId === userId) n.readAt ??= new Date().toISOString();
  }
  async create(userId: string, n: NewNotification) {
    this.items.push({
      id: randomUUID(),
      userId,
      data: {},
      readAt: null,
      createdAt: new Date().toISOString(),
      ...n,
    });
  }
  notify(userId: string, n: NewNotification) {
    return this.create(userId, n);
  }
  async broadcast(title: string, body: string) {
    const ids = this.customers();
    for (const id of ids) await this.create(id, { type: 'promo', title, body });
    return ids.length;
  }
}

export class InMemoryReviews implements ReviewRepository {
  readonly items: (Review & { productId: string; status: ReviewStatus })[] = [];
  readonly purchases = new Set<string>();
  names: (userId: string) => string = () => 'Ahmad Ali';

  async listPublished(productId: string, req: PageRequest) {
    return page(
      this.items.filter((r) => r.productId === productId && r.status === 'published'),
      req,
    );
  }
  async listAll(status: ReviewStatus | undefined, req: PageRequest) {
    return page(
      this.items.filter((r) => !status || r.status === status),
      req,
    );
  }
  async upsert(productId: string, userId: string, rating: number, comment: string | null) {
    const existing = this.items.find((r) => r.productId === productId && r.author.id === userId);
    if (existing) {
      Object.assign(existing, { rating, comment, status: 'published' });
      return existing.id;
    }
    const id = randomUUID();
    this.items.push({
      id,
      productId,
      rating,
      comment,
      status: 'published',
      author: { id: userId, fullName: this.names(userId) },
      createdAt: new Date().toISOString(),
      product: { id: productId, name: '' },
    });
    return id;
  }
  async findById(id: string) {
    return this.items.find((r) => r.id === id) ?? null;
  }
  async setStatus(id: string, status: ReviewStatus) {
    const r = this.items.find((x) => x.id === id);
    if (r) r.status = status;
  }
  async delete(id: string) {
    const i = this.items.findIndex((x) => x.id === id);
    if (i >= 0) this.items.splice(i, 1);
  }
  async hasPurchased(userId: string, productId: string) {
    return this.purchases.has(`${userId}:${productId}`);
  }
}

export class FakeDashboardStats implements DashboardRepository {
  constructor(private readonly orders: InMemoryOrders) {}
  async stats(days: number): Promise<DashboardStats> {
    const live = [...this.orders.items.values()].filter((o) => o.status !== 'cancelled');
    return {
      revenue: live.reduce((s, o) => s + o.total, 0),
      orders: live.length,
      previousRevenue: 0,
      previousOrders: 0,
      customers: 1,
      pendingOrders: live.filter((o) => o.status === 'placed' || o.status === 'processing').length,
      lowStockProducts: 0,
      revenueByDay: Array.from({ length: days }, (_, i) => ({
        date: `d${i}`,
        revenue: 0,
        orders: 0,
      })),
      ordersByStatus: { placed: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0 },
      topProducts: [],
    };
  }
}
