import { buildCategoryTree } from '../src/modules/catalog/domain/category';
import { isLive } from '../src/modules/catalog/domain/banner';
import { toSummary } from '../src/modules/catalog/domain/product';
import { category, product } from './fakes/in-memory';
import { AHMAD, expectDomainError, IDS, world } from './fakes/world';

describe('catalog domain', () => {
  it('builds a two-level tree; parents count their children products', () => {
    const tree = buildCategoryTree(
      [
        category({ id: 'b', name: 'Brakes', sortOrder: 2 }),
        category({ id: 'p', name: 'Pads', parentId: 'b' }),
        category({ id: 'a', name: 'Batteries', sortOrder: 1 }),
      ],
      new Map([
        ['p', 3],
        ['b', 1],
        ['a', 2],
      ]),
    );
    expect(tree.map((c) => c.name)).toEqual(['Batteries', 'Brakes']);
    expect(tree[1]!.productCount).toBe(4);
    expect(tree[1]!.children[0]).toMatchObject({ name: 'Pads', productCount: 3, children: [] });
  });

  it('summarises a product with its discount, stock and "new" flag', () => {
    const now = new Date('2026-12-07T00:00:00Z');
    const s = toSummary(
      product({
        id: 'x',
        name: 'Disc',
        price: 79.99,
        compareAtPrice: 99.99,
        stock: 0,
        createdAt: new Date('2026-12-01'),
      }),
      true,
      now,
    );
    expect(s).toMatchObject({
      discountPercent: 20,
      inStock: false,
      isNew: true,
      isFavorite: true,
      currency: 'USD',
    });
    const old = toSummary(
      product({ id: 'y', name: 'Old', createdAt: new Date('2026-10-01') }),
      false,
      now,
    );
    expect(old.isNew).toBe(false);
    expect(old.discountPercent).toBeNull();
  });

  it('shows banners only inside their time window', () => {
    const now = new Date('2026-12-07T00:00:00Z');
    const base = {
      id: '1',
      title: 't',
      highlight: null,
      subtitle: null,
      ctaLabel: 'Go',
      imageUrl: null,
      imagePath: null,
      linkType: 'none' as const,
      linkId: null,
      sortOrder: 0,
      isActive: true,
      startsAt: null,
      endsAt: null,
    };
    expect(isLive(base, now)).toBe(true);
    expect(isLive({ ...base, isActive: false }, now)).toBe(false);
    expect(isLive({ ...base, endsAt: new Date('2026-12-06') }, now)).toBe(false);
    expect(isLive({ ...base, startsAt: new Date('2026-12-08') }, now)).toBe(false);
  });
});

describe('storefront', () => {
  it('home feed: live banners, categories, featured, offers by discount, newest', async () => {
    const w = world();
    await w.adminBanners.create({
      title: 'High Quality',
      ctaLabel: 'Shop Now',
      linkType: 'offers',
    });
    await w.adminBanners.create({
      title: 'Off',
      ctaLabel: 'Go',
      linkType: 'none',
      isActive: false,
    });
    const home = await w.catalog.home();
    expect(home.banners.map((b) => b.title)).toEqual(['High Quality']);
    expect(home.categories.map((c) => c.name)).toEqual(['Batteries', 'Brake System']);
    expect(home.featured.map((p) => p.name).sort()).toEqual([
      'Brake Disc (Front)',
      'Car Battery 12V 70Ah',
    ]);
    expect(home.specialOffers.every((p) => p.discountPercent !== null)).toBe(true);
    expect(home.newArrivals.some((p) => p.name === 'Old Radiator')).toBe(false);
  });

  it('a category includes its sub-categories; inactive products are hidden', async () => {
    const w = world();
    const brakes = await w.catalog.listProducts({ category: 'brake-system' });
    expect(brakes.items.map((p) => p.name).sort()).toEqual([
      'Brake Disc (Front)',
      'Brake Pads (Set)',
    ]);
    const batteries = await w.catalog.listProducts({ category: IDS.batteries });
    expect(batteries.total).toBe(2);
    await expectDomainError(w.catalog.product(IDS.hidden), 'not_found');
    await expectDomainError(w.catalog.listProducts({ category: 'nope' }), 'not_found');
  });

  it('marks favourites for the signed-in shopper', async () => {
    const w = world();
    await w.wishlist.add(AHMAD, IDS.disc);
    const detail = await w.catalog.product('brake-disc-front', AHMAD);
    expect(detail.isFavorite).toBe(true);
    expect(detail.category).toMatchObject({ name: 'Disc' });
    expect((await w.catalog.product(IDS.disc)).isFavorite).toBe(false);
  });

  it('rejects a min price above the max', async () => {
    await expectDomainError(
      world().catalog.listProducts({ minPrice: 50, maxPrice: 10 }),
      'validation_failed',
    );
  });
});

describe('admin catalog', () => {
  it('creates a product with a unique slug and clean lists', async () => {
    const w = world();
    const created = await w.adminProducts.create({
      name: ' Brake Disc (Front) ',
      sku: 'brk-new',
      categoryId: IDS.discs,
      price: 59.99,
      stock: 5,
      features: ['Long Life', ' long life ', ''],
    });
    expect(created.slug).toBe('brake-disc-front-2');
    expect(created.sku).toBe('BRK-NEW');
    expect(created.features).toEqual(['Long Life']);
    expect(created.isActive).toBe(true);
  });

  it('refuses a "was" price that is not higher than the price, or an unknown category', async () => {
    const w = world();
    await expectDomainError(
      w.adminProducts.create({
        name: 'X',
        sku: 'X1',
        categoryId: IDS.discs,
        price: 50,
        compareAtPrice: 40,
        stock: 1,
      }),
      'validation_failed',
      /higher/,
    );
    await expectDomainError(
      w.adminProducts.create({
        name: 'X',
        sku: 'X1',
        categoryId: '00000000-0000-4000-8000-000000000000',
        price: 5,
        stock: 1,
      }),
      'validation_failed',
      /category/,
    );
    await expectDomainError(
      w.adminProducts.update(IDS.disc, { compareAtPrice: 10 }),
      'validation_failed',
    );
  });

  it('deletes a never-ordered product but only deactivates an ordered one', async () => {
    const w = world();
    w.repos.products.ordered.add(IDS.disc);
    expect(await w.adminProducts.remove(IDS.disc)).toEqual({ deleted: false });
    expect(w.repos.products.items.get(IDS.disc)!.isActive).toBe(false);
    expect(await w.adminProducts.remove(IDS.battery)).toEqual({ deleted: true });
    expect(w.repos.products.items.has(IDS.battery)).toBe(false);
  });

  it('manages pictures: the first one becomes the product picture', async () => {
    const w = world();
    await w.adminProducts.addImage(IDS.disc, Buffer.from('a'));
    let detail = await w.adminProducts.addImage(IDS.disc, Buffer.from('b'));
    const [first, second] = detail.images;
    detail = await w.adminProducts.reorderImages(IDS.disc, [second!.id, first!.id]);
    expect(detail.imageUrl).toBe(second!.url);
    await expectDomainError(
      w.adminProducts.reorderImages(IDS.disc, [first!.id]),
      'validation_failed',
    );
    detail = await w.adminProducts.removeImage(IDS.disc, second!.id);
    expect(detail.images).toHaveLength(1);
    expect(w.repos.images.removed).toContain('products/' + IDS.disc + '/2.webp');
  });

  it('keeps categories two levels deep and refuses to delete used ones', async () => {
    const w = world();
    await expectDomainError(
      w.adminCategories.create({ name: 'Ceramic', icon: 'brakes', parentId: IDS.pads }),
      'validation_failed',
      /Sub-categories/,
    );
    const lights = await w.adminCategories.create({ name: 'Lights', icon: 'lights' });
    expect(lights).toMatchObject({ slug: 'lights', productCount: 0, isActive: true });
    await expectDomainError(w.adminCategories.remove(IDS.brakes), 'conflict', /sub-categories/);
    await expectDomainError(w.adminCategories.remove(IDS.pads), 'conflict', /products/);
    await w.adminCategories.remove(lights.id);
  });

  it('validates banner targets and windows', async () => {
    const w = world();
    await expectDomainError(
      w.adminBanners.create({ title: 'T', ctaLabel: 'Go', linkType: 'category' }),
      'validation_failed',
    );
    await expectDomainError(
      w.adminBanners.create({
        title: 'T',
        ctaLabel: 'Go',
        linkType: 'none',
        startsAt: new Date('2026-12-10'),
        endsAt: new Date('2026-12-09'),
      }),
      'validation_failed',
    );
    const b = await w.adminBanners.create({
      title: 'T',
      ctaLabel: 'Go',
      linkType: 'category',
      linkId: IDS.brakes,
    });
    const moved = await w.adminBanners.update(b.id, { linkType: 'offers' });
    expect(moved.linkId).toBeNull();
  });

  it('keeps delivery days in order', async () => {
    const w = world();
    await expectDomainError(w.updateSettings.execute({ deliveryMinDays: 5 }), 'validation_failed');
    expect((await w.updateSettings.execute({ shippingFee: 7.5 })).shippingFee).toBe(7.5);
  });
});
