import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { REVIEW_STATUSES, type Paged, type ReviewStatus } from '@martnal/shared';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PageQueryDto } from '../../../core/presentation/page.dto';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import { Public } from '../../auth/presentation/decorators/public.decorator';
import { MinRole } from '../../auth/presentation/decorators/roles.decorator';
import { ReviewsUseCases } from '../application/reviews.use-cases';
import type { Review } from '../domain/review';

export class WriteReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 2000, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string | null;
}

export class AdminReviewsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: REVIEW_STATUSES })
  @IsOptional()
  @IsIn(REVIEW_STATUSES)
  status?: ReviewStatus;
}

export class ModerateReviewDto {
  @ApiProperty({ enum: REVIEW_STATUSES })
  @IsIn(REVIEW_STATUSES)
  status!: ReviewStatus;
}

const UUID = new ParseUUIDPipe();

@ApiTags('reviews')
@Controller('products/:id/reviews')
export class ProductReviewsController {
  constructor(private readonly reviews: ReviewsUseCases) {}

  @Get()
  @Public()
  list(@Param('id', UUID) id: string, @Query() query: PageQueryDto): Promise<Paged<Review>> {
    return this.reviews.forProduct(id, query.page, query.limit);
  }

  /** After a delivered order with this product. Posting again updates your review. */
  @Post()
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  write(
    @CurrentUser() user: AuthUser,
    @Param('id', UUID) id: string,
    @Body() body: WriteReviewDto,
  ): Promise<Review> {
    return this.reviews.write(user.id, id, body.rating, body.comment);
  }
}

@ApiTags('admin · reviews')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(private readonly reviews: ReviewsUseCases) {}

  @Get()
  list(@Query() query: AdminReviewsQueryDto): Promise<Paged<Review>> {
    return this.reviews.list(query.status, query.page, query.limit);
  }

  /** Hidden reviews leave the product page and its rating. */
  @Patch(':id')
  moderate(@Param('id', UUID) id: string, @Body() body: ModerateReviewDto): Promise<Review> {
    return this.reviews.moderate(id, body.status);
  }

  @Delete(':id')
  @MinRole('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', UUID) id: string): Promise<void> {
    return this.reviews.remove(id);
  }
}
