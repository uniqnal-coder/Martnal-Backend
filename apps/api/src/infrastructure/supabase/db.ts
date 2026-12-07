import type { SupabaseClient } from '@supabase/supabase-js';
import { DomainError } from '../../core/domain/domain-error';

/** The client, or 503 while no Supabase project is configured. */
export function requireDb(db: SupabaseClient | null): SupabaseClient {
  if (!db) throw DomainError.unavailable('The database is not configured');
  return db;
}

interface PostgrestLikeError {
  code?: string;
  message?: string;
  details?: string | null;
}

/** Messages raised by our SQL functions (`raise exception '<key>'`) → DomainErrors. */
const RAISED: Record<string, (details?: string | null) => DomainError> = {
  address_not_found: () => DomainError.notFound('That address was not found'),
  order_not_found: () => DomainError.notFound('Order not found'),
  cart_empty: () => DomainError.conflict('Your cart is empty'),
  out_of_stock: (product) =>
    DomainError.conflict(
      product
        ? `${product} is out of stock or not available in that quantity`
        : 'An item is out of stock',
      product ? { product } : undefined,
    ),
  invalid_transition: () => DomainError.conflict('The order cannot move to that status'),
  category_too_deep: () => DomainError.invalid('Sub-categories cannot have sub-categories'),
  category_has_children: () =>
    DomainError.invalid('A category with sub-categories cannot become a sub-category'),
};

/** Turns a Supabase/PostgREST error into a DomainError (never leaks SQL to clients). */
export function dbError(error: PostgrestLikeError, what = 'the request'): DomainError {
  const raised = error.message ? RAISED[error.message] : undefined;
  if (raised) return raised(error.details);
  switch (error.code) {
    case '23505':
      return DomainError.conflict(uniqueMessage(error.details ?? error.message ?? ''));
    case '23503':
      return DomainError.conflict(
        'It is still used elsewhere, or something it points to is missing',
      );
    case '23514':
    case '22P02':
    case '22001':
      return DomainError.invalid('Some values are not valid');
    case 'PGRST116':
      return DomainError.notFound('Not found');
    default:
      return DomainError.unavailable(`Could not complete ${what}, try again`);
  }
}

function uniqueMessage(details: string): string {
  if (details.includes('(sku)')) return 'A product with that SKU already exists';
  if (details.includes('(slug)')) return 'That slug is already used, choose another';
  return 'That already exists';
}

/** Throws the mapped error when a Supabase call failed; returns its data otherwise. */
export function unwrap<T>(result: { data: T; error: PostgrestLikeError | null }, what?: string): T {
  if (result.error) throw dbError(result.error, what);
  return result.data;
}

/** Strips characters that have meaning in PostgREST filters from a search box value. */
export function searchTerm(q: string | undefined): string | null {
  const cleaned = (q ?? '')
    .replace(/[,()*%\\:"'.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : null;
}

export const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
export const numOrNull = (v: unknown): number | null =>
  v === null || v === undefined ? null : Number(v);

/** Like unwrap, for list queries: an empty list instead of null. */
export function unwrapRows<T>(
  result: { data: T[] | null; error: PostgrestLikeError | null },
  what?: string,
): T[] {
  if (result.error) throw dbError(result.error, what);
  return result.data ?? [];
}
