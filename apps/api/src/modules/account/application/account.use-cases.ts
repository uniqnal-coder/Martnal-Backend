import { DomainError } from '../../../core/domain/domain-error';
import type { ProductRepository } from '../../catalog/domain/ports';
import type { ProductSummary } from '../../catalog/domain/product';
import type { Clock } from '../../catalog/domain/ports';
import { ProductViews } from '../../catalog/application/product-views';
import {
  isValidPhone,
  MAX_ADDRESSES,
  type AccountDeleter,
  type Address,
  type AddressInput,
  type AddressRepository,
  type Profile,
  type ProfilePatch,
  type ProfileRepository,
  type WishlistRepository,
} from '../domain/account';

/** The signed-in person's own profile. */
export class ProfileUseCases {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly deleter: AccountDeleter,
  ) {}

  async me(userId: string): Promise<Profile> {
    const profile = await this.profiles.findById(userId);
    if (!profile) throw DomainError.notFound('Your profile was not found, sign in again');
    return profile;
  }

  async update(userId: string, patch: ProfilePatch): Promise<Profile> {
    const clean: ProfilePatch = {};
    if (patch.fullName !== undefined) {
      const name = patch.fullName.trim();
      if (!name) throw DomainError.invalid('Enter your name');
      clean.fullName = name;
    }
    if (patch.phone !== undefined) {
      const phone = patch.phone?.trim() || null;
      if (phone && !isValidPhone(phone)) throw DomainError.invalid('Enter a valid phone number');
      clean.phone = phone;
    }
    await this.me(userId);
    return this.profiles.update(userId, clean);
  }

  async deleteAccount(userId: string): Promise<void> {
    await this.deleter.delete(userId);
  }
}

/** Delivery addresses. The first is the default; there is always one default when any exist. */
export class AddressUseCases {
  constructor(private readonly addresses: AddressRepository) {}

  list(userId: string): Promise<Address[]> {
    return this.addresses.list(userId);
  }

  async create(userId: string, input: AddressInput): Promise<Address> {
    this.check(input);
    const count = await this.addresses.count(userId);
    if (count >= MAX_ADDRESSES)
      throw DomainError.conflict(`You can save up to ${MAX_ADDRESSES} addresses`);
    const created = await this.addresses.create(userId, { ...input, isDefault: false });
    if (input.isDefault || count === 0) await this.addresses.makeDefault(userId, created.id);
    return (await this.addresses.findById(userId, created.id))!;
  }

  async update(userId: string, id: string, patch: Partial<AddressInput>): Promise<Address> {
    const current = await this.addresses.findById(userId, id);
    if (!current) throw DomainError.notFound('Address not found');
    const { isDefault, ...fields } = patch;
    this.check({ ...current, ...fields });
    if (Object.keys(fields).length > 0) await this.addresses.update(userId, id, fields);
    if (isDefault === true) await this.addresses.makeDefault(userId, id);
    // Unticking the default does nothing: choose another address as default instead.
    return (await this.addresses.findById(userId, id))!;
  }

  async remove(userId: string, id: string): Promise<void> {
    const current = await this.addresses.findById(userId, id);
    if (!current) throw DomainError.notFound('Address not found');
    await this.addresses.delete(userId, id);
    if (current.isDefault) {
      const [next] = await this.addresses.list(userId);
      if (next) await this.addresses.makeDefault(userId, next.id);
    }
  }

  private check(a: Pick<AddressInput, 'phone'>): void {
    if (!isValidPhone(a.phone)) throw DomainError.invalid('Enter a valid phone number');
  }
}

/** Saved products. */
export class WishlistUseCases {
  private readonly views: ProductViews;

  constructor(
    private readonly wishlist: WishlistRepository,
    private readonly products: ProductRepository,
    clock: Clock,
  ) {
    this.views = new ProductViews(products, clock);
  }

  async list(userId: string): Promise<ProductSummary[]> {
    const ids = await this.wishlist.productIds(userId);
    const records = await this.products.findManyByIds(ids);
    const byId = new Map(records.filter((r) => r.isActive).map((r) => [r.id, r]));
    const ordered = ids.map((id) => byId.get(id)).filter((r) => r !== undefined);
    return this.views.summaries(ordered, userId);
  }

  async add(userId: string, productId: string): Promise<void> {
    const product = await this.products.findById(productId);
    if (!product || !product.isActive) throw DomainError.notFound('Product not found');
    await this.wishlist.add(userId, productId);
  }

  remove(userId: string, productId: string): Promise<void> {
    return this.wishlist.remove(userId, productId);
  }
}
