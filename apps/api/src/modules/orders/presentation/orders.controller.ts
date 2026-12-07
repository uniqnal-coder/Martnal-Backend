import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type OrderStatus,
  type Paged,
  type PaymentMethod,
  type PaymentStatus,
} from '@martnal/shared';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../../core/presentation/page.dto';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import { MinRole } from '../../auth/presentation/decorators/roles.decorator';
import { CustomerOrdersUseCases, StaffOrdersUseCases } from '../application/orders.use-cases';
import type { Order } from '../domain/order';

export class PlaceOrderDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  addressId!: string;

  @ApiProperty({ enum: PAYMENT_METHODS, example: 'cash_on_delivery' })
  @IsIn(PAYMENT_METHODS)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, example: 'Please call before delivery' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string | null;
}

export class MyOrdersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ORDER_STATUSES })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;
}

export class AdminOrdersQueryDto extends MyOrdersQueryDto {
  @ApiPropertyOptional({ description: 'Order number, customer name, phone or email' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class SetOrderStatusDto {
  @ApiProperty({ enum: ORDER_STATUSES })
  @IsIn(ORDER_STATUSES)
  status!: OrderStatus;

  @ApiPropertyOptional({ maxLength: 500, nullable: true, example: 'Handed to the courier' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class SetPaymentStatusDto {
  @ApiProperty({ enum: PAYMENT_STATUSES })
  @IsIn(PAYMENT_STATUSES)
  paymentStatus!: PaymentStatus;
}

const UUID = new ParseUUIDPipe();

@ApiTags('orders')
@ApiBearerAuth()
@Controller('me/orders')
export class MyOrdersController {
  constructor(private readonly orders: CustomerOrdersUseCases) {}

  /** Places the cart as an order. 409 when the cart is empty or something ran out. */
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  place(@CurrentUser() user: AuthUser, @Body() body: PlaceOrderDto): Promise<Order> {
    return this.orders.place(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: MyOrdersQueryDto): Promise<Paged<Order>> {
    return this.orders.list(user.id, query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', UUID) id: string): Promise<Order> {
    return this.orders.get(user.id, id);
  }

  /** Only while the order is still `placed`. Stock goes back on the shelf. */
  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id', UUID) id: string): Promise<Order> {
    return this.orders.cancel(user.id, id);
  }
}

@ApiTags('admin · orders')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly orders: StaffOrdersUseCases) {}

  @Get()
  list(@Query() query: AdminOrdersQueryDto): Promise<Paged<Order>> {
    return this.orders.list(
      {
        status: query.status,
        q: query.q,
        from: query.from ? new Date(query.from) : undefined,
        to: query.to ? new Date(query.to) : undefined,
      },
      query.page,
      query.limit,
    );
  }

  @Get(':id')
  get(@Param('id', UUID) id: string): Promise<Order> {
    return this.orders.get(id);
  }

  /** placed → processing → shipped → delivered; cancel any time before delivery. */
  @Patch(':id/status')
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', UUID) id: string,
    @Body() body: SetOrderStatusDto,
  ): Promise<Order> {
    return this.orders.setStatus(user.id, id, body.status, body.note);
  }

  @Patch(':id/payment')
  setPayment(@Param('id', UUID) id: string, @Body() body: SetPaymentStatusDto): Promise<Order> {
    return this.orders.setPaymentStatus(id, body.paymentStatus);
  }
}
