export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;

/** Every list in the API: `{ items, total, page, limit }`. */
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export function clampPage(page: number | undefined): number {
  return page && Number.isFinite(page) && page >= 1 ? Math.trunc(page) : 1;
}

export function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return PAGE_SIZE_DEFAULT;
  return Math.min(Math.max(Math.trunc(limit), 1), PAGE_SIZE_MAX);
}
