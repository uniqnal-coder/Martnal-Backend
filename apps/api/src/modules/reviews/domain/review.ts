import type { Paged, ReviewStatus } from '@martnal/shared';
import type { PageRequest } from '../../../core/domain/paging';

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  author: { id: string; fullName: string };
  createdAt: string;
  status?: ReviewStatus;
  product?: { id: string; name: string };
}

export interface ReviewRepository {
  listPublished(productId: string, page: PageRequest): Promise<Paged<Review>>;
  listAll(status: ReviewStatus | undefined, page: PageRequest): Promise<Paged<Review>>;
  /** One review per person and product: posting again replaces it. */
  upsert(
    productId: string,
    userId: string,
    rating: number,
    comment: string | null,
  ): Promise<string>;
  findById(id: string): Promise<Review | null>;
  setStatus(id: string, status: ReviewStatus): Promise<void>;
  delete(id: string): Promise<void>;
  /** The person received an order containing the product. */
  hasPurchased(userId: string, productId: string): Promise<boolean>;
}
export const REVIEW_REPOSITORY = Symbol('REVIEW_REPOSITORY');
