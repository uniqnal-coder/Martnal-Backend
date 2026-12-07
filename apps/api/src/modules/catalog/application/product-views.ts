import type { Clock, ProductRepository } from '../domain/ports';
import { toSummary, type ProductRecord, type ProductSummary } from '../domain/product';

/** Turns product records into API summaries, marking the signed-in person's favourites. */
export class ProductViews {
  constructor(
    private readonly products: ProductRepository,
    private readonly clock: Clock,
  ) {}

  async summaries(records: ProductRecord[], userId?: string): Promise<ProductSummary[]> {
    const favorites =
      userId && records.length > 0
        ? await this.products.favoriteIds(
            userId,
            records.map((r) => r.id),
          )
        : new Set<string>();
    const now = this.clock();
    return records.map((r) => toSummary(r, favorites.has(r.id), now));
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string): boolean => UUID.test(v);
