import type { Paged, ReviewStatus } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { pageRequest } from '../../../core/domain/paging';
import type { ProductRepository } from '../../catalog/domain/ports';
import type { Review, ReviewRepository } from '../domain/review';

export class ReviewsUseCases {
  constructor(
    private readonly reviews: ReviewRepository,
    private readonly products: ProductRepository,
  ) {}

  async forProduct(productId: string, page?: number, limit?: number): Promise<Paged<Review>> {
    const product = await this.products.findById(productId);
    if (!product || !product.isActive) throw DomainError.notFound('Product not found');
    return this.reviews.listPublished(productId, pageRequest(page, limit));
  }

  /** Only people who received the product may review it. */
  async write(
    userId: string,
    productId: string,
    rating: number,
    comment?: string | null,
  ): Promise<Review> {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw DomainError.invalid('Rate the product from 1 to 5 stars');
    }
    const product = await this.products.findById(productId);
    if (!product) throw DomainError.notFound('Product not found');
    if (!(await this.reviews.hasPurchased(userId, productId))) {
      throw DomainError.forbidden('You can review products after they are delivered to you');
    }
    const id = await this.reviews.upsert(productId, userId, rating, comment?.trim() || null);
    const review = await this.reviews.findById(id);
    if (!review) throw DomainError.notFound('Review not found');
    const { status: _status, product: _product, ...view } = review;
    return view;
  }

  list(status: ReviewStatus | undefined, page?: number, limit?: number): Promise<Paged<Review>> {
    return this.reviews.listAll(status, pageRequest(page, limit));
  }

  async moderate(id: string, status: ReviewStatus): Promise<Review> {
    if (!(await this.reviews.findById(id))) throw DomainError.notFound('Review not found');
    await this.reviews.setStatus(id, status);
    return (await this.reviews.findById(id))!;
  }

  async remove(id: string): Promise<void> {
    if (!(await this.reviews.findById(id))) throw DomainError.notFound('Review not found');
    await this.reviews.delete(id);
  }
}
