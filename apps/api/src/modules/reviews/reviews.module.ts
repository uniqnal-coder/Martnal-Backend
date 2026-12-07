import { Module } from '@nestjs/common';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { CatalogModule } from '../catalog/catalog.module';
import { PRODUCT_REPOSITORY, type ProductRepository } from '../catalog/domain/ports';
import { ReviewsUseCases } from './application/reviews.use-cases';
import { REVIEW_REPOSITORY, type ReviewRepository } from './domain/review';
import { SupabaseReviewRepository } from './infrastructure/supabase-review.repository';
import {
  AdminReviewsController,
  ProductReviewsController,
} from './presentation/reviews.controller';

@Module({
  imports: [CatalogModule],
  controllers: [ProductReviewsController, AdminReviewsController],
  providers: [
    {
      provide: REVIEW_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): ReviewRepository => new SupabaseReviewRepository(db),
    },
    {
      provide: ReviewsUseCases,
      inject: [REVIEW_REPOSITORY, PRODUCT_REPOSITORY],
      useFactory: (r: ReviewRepository, p: ProductRepository) => new ReviewsUseCases(r, p),
    },
  ],
})
export class ReviewsModule {}
