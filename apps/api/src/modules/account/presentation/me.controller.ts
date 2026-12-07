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
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { ProductSummary } from '../../catalog/domain/product';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import {
  AddressUseCases,
  ProfileUseCases,
  WishlistUseCases,
} from '../application/account.use-cases';
import type { Address, Profile } from '../domain/account';
import { CreateAddressDto, UpdateAddressDto, UpdateMeDto } from './dto/account.dto';

const UUID = new ParseUUIDPipe();

/** The signed-in person's profile, addresses and wishlist. */
@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly profile: ProfileUseCases,
    private readonly addresses: AddressUseCases,
    private readonly wishlist: WishlistUseCases,
  ) {}

  @Get()
  me(@CurrentUser() user: AuthUser): Promise<Profile> {
    return this.profile.me(user.id);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() body: UpdateMeDto): Promise<Profile> {
    return this.profile.update(user.id, body);
  }

  /** Deletes the account. Orders are kept for the store's records without the person's link. */
  @Delete()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: AuthUser): Promise<void> {
    return this.profile.deleteAccount(user.id);
  }

  @Get('addresses')
  listAddresses(@CurrentUser() user: AuthUser): Promise<Address[]> {
    return this.addresses.list(user.id);
  }

  @Post('addresses')
  createAddress(@CurrentUser() user: AuthUser, @Body() body: CreateAddressDto): Promise<Address> {
    return this.addresses.create(user.id, {
      label: body.label,
      recipientName: body.recipientName,
      phone: body.phone,
      city: body.city,
      area: body.area || null,
      street: body.street || null,
      details: body.details || null,
      postalCode: body.postalCode || null,
      isDefault: body.isDefault ?? false,
    });
  }

  @Patch('addresses/:id')
  updateAddress(
    @CurrentUser() user: AuthUser,
    @Param('id', UUID) id: string,
    @Body() body: UpdateAddressDto,
  ): Promise<Address> {
    return this.addresses.update(user.id, id, body);
  }

  @Delete('addresses/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeAddress(@CurrentUser() user: AuthUser, @Param('id', UUID) id: string): Promise<void> {
    return this.addresses.remove(user.id, id);
  }

  @Get('wishlist')
  listWishlist(@CurrentUser() user: AuthUser): Promise<ProductSummary[]> {
    return this.wishlist.list(user.id);
  }

  @Put('wishlist/:productId')
  @HttpCode(HttpStatus.NO_CONTENT)
  addToWishlist(
    @CurrentUser() user: AuthUser,
    @Param('productId', UUID) productId: string,
  ): Promise<void> {
    return this.wishlist.add(user.id, productId);
  }

  @Delete('wishlist/:productId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeFromWishlist(
    @CurrentUser() user: AuthUser,
    @Param('productId', UUID) productId: string,
  ): Promise<void> {
    return this.wishlist.remove(user.id, productId);
  }
}
