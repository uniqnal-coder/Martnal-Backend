import { roundMoney } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { ProductViews } from '../../catalog/application/product-views';
import type { Clock, ProductRepository, SettingsRepository } from '../../catalog/domain/ports';
import { buildCart, MAX_LINE_QUANTITY, type Cart, type CartRepository } from '../domain/cart';

/** The signed-in person's cart, priced live from the catalog. */
export class CartUseCases {
  private readonly views: ProductViews;

  constructor(
    private readonly cart: CartRepository,
    private readonly products: ProductRepository,
    private readonly settings: SettingsRepository,
    clock: Clock,
  ) {
    this.views = new ProductViews(products, clock);
  }

  async get(userId: string): Promise<Cart> {
    const lines = await this.cart.lines(userId);
    const records = await this.products.findManyByIds(lines.map((l) => l.productId));
    const summaries = await this.views.summaries(records, userId);
    const byId = new Map(summaries.map((s) => [s.id, s]));
    const items = lines.flatMap((l) => {
      const product = byId.get(l.productId);
      return product
        ? [{ product, quantity: l.quantity, lineTotal: roundMoney(product.price * l.quantity) }]
        : [];
    });
    return buildCart(items, await this.settings.get());
  }

  /** Sets how many of a product are in the cart (adds it when missing). */
  async setQuantity(userId: string, productId: string, quantity: number): Promise<Cart> {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QUANTITY) {
      throw DomainError.invalid(`Quantity must be between 1 and ${MAX_LINE_QUANTITY}`);
    }
    const product = await this.products.findById(productId);
    if (!product || !product.isActive) throw DomainError.notFound('Product not found');
    if (product.stock === 0) throw DomainError.conflict(`${product.name} is out of stock`);
    if (quantity > product.stock) {
      throw DomainError.conflict(`Only ${product.stock} of ${product.name} left`, {
        available: product.stock,
      });
    }
    await this.cart.setQuantity(userId, productId, quantity);
    return this.get(userId);
  }

  async remove(userId: string, productId: string): Promise<Cart> {
    await this.cart.remove(userId, productId);
    return this.get(userId);
  }

  async clear(userId: string): Promise<Cart> {
    await this.cart.clear(userId);
    return this.get(userId);
  }
}
