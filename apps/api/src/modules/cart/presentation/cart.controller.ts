import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import { CartUseCases } from '../application/cart.use-cases';
import { MAX_LINE_QUANTITY, type Cart } from '../domain/cart';

export class SetQuantityDto {
  @ApiProperty({ minimum: 1, maximum: MAX_LINE_QUANTITY, example: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_LINE_QUANTITY)
  quantity!: number;
}

const UUID = new ParseUUIDPipe();

@ApiTags('cart')
@ApiBearerAuth()
@Controller('me/cart')
export class CartController {
  constructor(private readonly cart: CartUseCases) {}

  @Get()
  get(@CurrentUser() user: AuthUser): Promise<Cart> {
    return this.cart.get(user.id);
  }

  /** Adds the product or changes its quantity. 409 when there is not enough stock. */
  @Put('items/:productId')
  set(
    @CurrentUser() user: AuthUser,
    @Param('productId', UUID) productId: string,
    @Body() body: SetQuantityDto,
  ): Promise<Cart> {
    return this.cart.setQuantity(user.id, productId, body.quantity);
  }

  @Delete('items/:productId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('productId', UUID) productId: string,
  ): Promise<Cart> {
    return this.cart.remove(user.id, productId);
  }

  @Delete()
  clear(@CurrentUser() user: AuthUser): Promise<Cart> {
    return this.cart.clear(user.id);
  }
}
