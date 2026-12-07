import type { Membership, Role } from '@martnal/shared';

export interface Profile {
  id: string;
  email: string | null;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: Role;
  membership: Membership;
  suspendedUntil: string | null;
  createdAt: string;
}

export interface ProfilePatch {
  fullName?: string;
  phone?: string | null;
}

export interface Address {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  area: string | null;
  street: string | null;
  details: string | null;
  postalCode: string | null;
  isDefault: boolean;
  createdAt: string;
}

export type AddressInput = Omit<Address, 'id' | 'createdAt'>;

export const MAX_ADDRESSES = 20;

/** Phone numbers: digits with optional +, spaces, dashes and brackets (Iraqi or international). */
export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return /^\+?[\d\s\-()]{4,32}$/.test(phone.trim()) && digits.length >= 7 && digits.length <= 15;
}

export interface ProfileRepository {
  findById(id: string): Promise<Profile | null>;
  update(id: string, patch: ProfilePatch): Promise<Profile>;
}
export const PROFILE_REPOSITORY = Symbol('PROFILE_REPOSITORY');

export interface AddressRepository {
  list(userId: string): Promise<Address[]>;
  findById(userId: string, id: string): Promise<Address | null>;
  count(userId: string): Promise<number>;
  create(userId: string, input: AddressInput): Promise<Address>;
  update(userId: string, id: string, patch: Partial<AddressInput>): Promise<Address>;
  /** Makes this the default and clears the flag on the others. */
  makeDefault(userId: string, id: string): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
}
export const ADDRESS_REPOSITORY = Symbol('ADDRESS_REPOSITORY');

export interface WishlistRepository {
  /** Product ids, newest first. */
  productIds(userId: string): Promise<string[]>;
  add(userId: string, productId: string): Promise<void>;
  remove(userId: string, productId: string): Promise<void>;
}
export const WISHLIST_REPOSITORY = Symbol('WISHLIST_REPOSITORY');

/** Deletes the sign-in account (the profile and personal rows cascade; orders are kept). */
export interface AccountDeleter {
  delete(userId: string): Promise<void>;
}
export const ACCOUNT_DELETER = Symbol('ACCOUNT_DELETER');
