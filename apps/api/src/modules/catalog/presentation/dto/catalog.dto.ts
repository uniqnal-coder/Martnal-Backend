import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ADMIN_PRODUCT_STATUSES,
  BANNER_LINK_TYPES,
  CATEGORY_ICONS,
  PRODUCT_SORTS,
  type AdminProductStatus,
  type BannerLinkType,
  type CategoryIcon,
  type ProductSort,
} from '@martnal/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../../core/presentation/page.dto';
import { Optional, QueryBoolean, Trim } from '../../../../core/presentation/validation';

const MONEY = { maxDecimalPlaces: 2 } as const;
const MAX_PRICE = 1_000_000;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// ── Storefront queries ──

export class ProductQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Search name, SKU and brand' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Category id or slug (includes sub-categories)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ enum: PRODUCT_SORTS, default: 'popular' })
  @IsOptional()
  @IsIn(PRODUCT_SORTS)
  sort?: ProductSort;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber(MONEY)
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber(MONEY)
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  onSale?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  featured?: boolean;
}

export class AdminProductQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Category id or slug' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ enum: ADMIN_PRODUCT_STATUSES })
  @IsOptional()
  @IsIn(ADMIN_PRODUCT_STATUSES)
  status?: AdminProductStatus;

  @ApiPropertyOptional({ enum: PRODUCT_SORTS, default: 'newest' })
  @IsOptional()
  @IsIn(PRODUCT_SORTS)
  sort?: ProductSort;
}

// ── Products ──
// Shared optional fields; Create and Update each add the core fields (required vs optional).
// (A subclass cannot make an inherited optional field required: the parent's ValidateIf wins.)

class ProductFieldsDto {
  @ApiPropertyOptional({ pattern: SLUG.source })
  @Optional()
  @IsString()
  @Matches(SLUG, { message: 'slug may use lowercase letters, digits and dashes' })
  @MaxLength(100)
  slug?: string;

  @ApiPropertyOptional({
    example: 99.99,
    nullable: true,
    description: 'The "was" price; null removes the sale',
  })
  @IsOptional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(MAX_PRICE)
  compareAtPrice?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  brand?: string | null;

  @ApiPropertyOptional({ maxLength: 5000 })
  @Optional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ type: [String], example: ['High Performance', 'Long Life'] })
  @Optional()
  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  features?: string[];

  @ApiPropertyOptional({ type: [String], example: ['BMW 5 Series 2017-2023'] })
  @Optional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  compatibleWith?: string[];

  @ApiPropertyOptional()
  @Optional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @Optional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ default: 5 })
  @Optional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  lowStockThreshold?: number;
}

const SKU = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SKU_MESSAGE = { message: 'sku may use letters, digits, . _ - (up to 64)' };

export class CreateProductDto extends ProductFieldsDto {
  @ApiProperty({ maxLength: 160, example: 'Brake Disc (Front)' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 'BRK-DSC-F01' })
  @Trim()
  @IsString()
  @Matches(SKU, SKU_MESSAGE)
  sku!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ example: 79.99 })
  @IsNumber(MONEY)
  @Min(0)
  @Max(MAX_PRICE)
  price!: number;

  @ApiProperty({ example: 40 })
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock!: number;
}

export class UpdateProductDto extends ProductFieldsDto {
  @ApiPropertyOptional({ maxLength: 160 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional()
  @Optional()
  @Trim()
  @IsString()
  @Matches(SKU, SKU_MESSAGE)
  sku?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @Optional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @Optional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(MAX_PRICE)
  price?: number;

  @ApiPropertyOptional()
  @Optional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  stock?: number;
}

export class ReorderImagesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  imageIds!: string[];
}

// ── Categories ──

class CategoryFieldsDto {
  @ApiPropertyOptional({ pattern: SLUG.source })
  @Optional()
  @IsString()
  @Matches(SLUG, { message: 'slug may use lowercase letters, digits and dashes' })
  @MaxLength(80)
  slug?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'null makes it top-level' })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @ApiPropertyOptional()
  @Optional()
  @IsInt()
  @Min(-1000)
  @Max(1000)
  sortOrder?: number;

  @ApiPropertyOptional()
  @Optional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCategoryDto extends CategoryFieldsDto {
  @ApiProperty({ maxLength: 80, example: 'Brake System' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ enum: CATEGORY_ICONS })
  @IsIn(CATEGORY_ICONS)
  icon!: CategoryIcon;
}

export class UpdateCategoryDto extends CategoryFieldsDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ enum: CATEGORY_ICONS })
  @Optional()
  @IsIn(CATEGORY_ICONS)
  icon?: CategoryIcon;
}

// ── Banners ──

class BannerFieldsDto {
  @ApiPropertyOptional({ maxLength: 80, nullable: true, example: 'Car Spare Parts' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  highlight?: string | null;

  @ApiPropertyOptional({
    maxLength: 160,
    nullable: true,
    example: 'Original • Reliable • Best Price',
  })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  subtitle?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  linkId?: string | null;

  @ApiPropertyOptional()
  @Optional()
  @IsInt()
  @Min(-1000)
  @Max(1000)
  sortOrder?: number;

  @ApiPropertyOptional()
  @Optional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  startsAt?: string | null;

  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}

export class CreateBannerDto extends BannerFieldsDto {
  @ApiProperty({ maxLength: 80, example: 'High Quality' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  title!: string;

  @ApiProperty({ maxLength: 30, example: 'Shop Now' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  ctaLabel!: string;

  @ApiProperty({ enum: BANNER_LINK_TYPES })
  @IsIn(BANNER_LINK_TYPES)
  linkType!: BannerLinkType;
}

export class UpdateBannerDto extends BannerFieldsDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  title?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @Optional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  ctaLabel?: string;

  @ApiPropertyOptional({ enum: BANNER_LINK_TYPES })
  @Optional()
  @IsIn(BANNER_LINK_TYPES)
  linkType?: BannerLinkType;
}

// ── Settings ──

export class UpdateSettingsDto {
  @ApiPropertyOptional({ example: 10 })
  @Optional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(10_000)
  shippingFee?: number;

  @ApiPropertyOptional({
    example: 500,
    nullable: true,
    description: 'null turns free shipping off',
  })
  @IsOptional()
  @IsNumber(MONEY)
  @Min(0)
  @Max(MAX_PRICE)
  freeShippingThreshold?: number | null;

  @ApiPropertyOptional()
  @Optional()
  @IsInt()
  @Min(0)
  @Max(60)
  deliveryMinDays?: number;

  @ApiPropertyOptional()
  @Optional()
  @IsInt()
  @Min(0)
  @Max(60)
  deliveryMaxDays?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  supportPhone?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  supportEmail?: string | null;
}

/** ISO strings from the body → Dates for the domain (null clears). */
export const toDate = (v: string | null | undefined): Date | null | undefined =>
  v === undefined ? undefined : v === null ? null : new Date(v);
