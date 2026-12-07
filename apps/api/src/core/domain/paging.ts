import { clampLimit, clampPage, type Paged } from '@martnal/shared';

export type { Paged };

/** Page and limit after clamping, plus the row range for `range(from, to)`. */
export interface PageRequest {
  page: number;
  limit: number;
  from: number;
  to: number;
}

export function pageRequest(page?: number, limit?: number): PageRequest {
  const p = clampPage(page);
  const l = clampLimit(limit);
  return { page: p, limit: l, from: (p - 1) * l, to: p * l - 1 };
}

export function paged<T>(items: T[], total: number, req: PageRequest): Paged<T> {
  return { items, total, page: req.page, limit: req.limit };
}

export function mapPaged<T, U>(page: Paged<T>, fn: (item: T) => U): Paged<U> {
  return { ...page, items: page.items.map(fn) };
}
