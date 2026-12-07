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
  Put,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Paged } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { ImageUpload } from '../../../core/presentation/validation';
import { MinRole } from '../../auth/presentation/decorators/roles.decorator';
import {
  AdminBannersUseCases,
  AdminCategoriesUseCases,
  AdminProductsUseCases,
  UpdateSettingsUseCase,
} from '../application/admin-catalog.use-cases';
import { CatalogUseCases } from '../application/catalog.use-cases';
import type { Banner } from '../domain/banner';
import type { Category } from '../domain/category';
import type { ProductDetail, ProductSummary } from '../domain/product';
import type { StoreSettings } from '../domain/settings';
import {
  AdminProductQueryDto,
  CreateBannerDto,
  CreateCategoryDto,
  CreateProductDto,
  ReorderImagesDto,
  toDate,
  UpdateBannerDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateSettingsDto,
} from './dto/catalog.dto';

const UUID = new ParseUUIDPipe();

function bytes(file: Express.Multer.File | undefined): Buffer {
  if (!file?.buffer) throw DomainError.invalid('Attach the picture as the "file" field');
  return file.buffer;
}

@ApiTags('admin · products')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin/products')
export class AdminProductsController {
  constructor(private readonly products: AdminProductsUseCases) {}

  @Get()
  list(@Query() query: AdminProductQueryDto): Promise<Paged<ProductSummary>> {
    return this.products.list(query);
  }

  @Get(':id')
  get(@Param('id', UUID) id: string): Promise<ProductDetail> {
    return this.products.get(id);
  }

  @Post()
  create(@Body() body: CreateProductDto): Promise<ProductDetail> {
    return this.products.create(body);
  }

  @Patch(':id')
  update(@Param('id', UUID) id: string, @Body() body: UpdateProductDto): Promise<ProductDetail> {
    return this.products.update(id, body);
  }

  /** Deletes a product that was never ordered; deactivates one that was. */
  @Delete(':id')
  @MinRole('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', UUID) id: string): Promise<void> {
    await this.products.remove(id);
  }

  /** Add a picture (JPEG, PNG or WebP, up to 8 MB) as the `file` field. Up to 10 per product. */
  @Post(':id/images')
  @ImageUpload()
  addImage(
    @Param('id', UUID) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<ProductDetail> {
    return this.products.addImage(id, bytes(file));
  }

  @Delete(':id/images/:imageId')
  removeImage(
    @Param('id', UUID) id: string,
    @Param('imageId', UUID) imageId: string,
  ): Promise<ProductDetail> {
    return this.products.removeImage(id, imageId);
  }

  /** The first picture is the one shown in lists. */
  @Put(':id/images/order')
  reorder(@Param('id', UUID) id: string, @Body() body: ReorderImagesDto): Promise<ProductDetail> {
    return this.products.reorderImages(id, body.imageIds);
  }
}

@ApiTags('admin · categories')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly categories: AdminCategoriesUseCases) {}

  /** Every category (inactive too), as a tree. */
  @Get()
  list(): Promise<Category[]> {
    return this.categories.tree();
  }

  @Post()
  create(@Body() body: CreateCategoryDto): Promise<Category> {
    return this.categories.create(body);
  }

  @Patch(':id')
  update(@Param('id', UUID) id: string, @Body() body: UpdateCategoryDto): Promise<Category> {
    return this.categories.update(id, body);
  }

  /** 409 while it still has products or sub-categories. */
  @Delete(':id')
  @MinRole('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', UUID) id: string): Promise<void> {
    return this.categories.remove(id);
  }

  @Post(':id/image')
  @ImageUpload()
  setImage(
    @Param('id', UUID) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<Category> {
    return this.categories.setImage(id, bytes(file));
  }
}

@ApiTags('admin · banners')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin/banners')
export class AdminBannersController {
  constructor(private readonly banners: AdminBannersUseCases) {}

  @Get()
  list(): Promise<Banner[]> {
    return this.banners.list();
  }

  @Post()
  create(@Body() body: CreateBannerDto): Promise<Banner> {
    return this.banners.create({
      ...body,
      startsAt: toDate(body.startsAt),
      endsAt: toDate(body.endsAt),
    });
  }

  @Patch(':id')
  update(@Param('id', UUID) id: string, @Body() body: UpdateBannerDto): Promise<Banner> {
    return this.banners.update(id, {
      ...body,
      startsAt: toDate(body.startsAt),
      endsAt: toDate(body.endsAt),
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', UUID) id: string): Promise<void> {
    return this.banners.remove(id);
  }

  @Post(':id/image')
  @ImageUpload()
  setImage(
    @Param('id', UUID) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<Banner> {
    return this.banners.setImage(id, bytes(file));
  }
}

@ApiTags('admin · settings')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(
    private readonly catalog: CatalogUseCases,
    private readonly updateSettings: UpdateSettingsUseCase,
  ) {}

  @Get()
  get(): Promise<StoreSettings> {
    return this.catalog.storeSettings();
  }

  @Patch()
  @MinRole('admin')
  update(@Body() body: UpdateSettingsDto): Promise<StoreSettings> {
    return this.updateSettings.execute(body);
  }
}
