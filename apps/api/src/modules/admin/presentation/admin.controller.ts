import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { MEMBERSHIPS, ROLES, type Membership, type Paged, type Role } from '@martnal/shared';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../../core/presentation/page.dto';
import { Optional } from '../../../core/presentation/validation';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import { MinRole } from '../../auth/presentation/decorators/roles.decorator';
import { CustomersUseCases, DashboardUseCase } from '../application/admin.use-cases';
import type { CustomerDetail, CustomerSummary, Dashboard } from '../domain/admin';

export class DashboardQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

export class CustomersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Name, email or phone' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ROLES })
  @IsOptional()
  @IsIn(ROLES)
  role?: Role;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional({ enum: MEMBERSHIPS })
  @Optional()
  @IsIn(MEMBERSHIPS)
  membership?: Membership;

  @ApiPropertyOptional({
    format: 'date-time',
    nullable: true,
    description: 'null lifts the suspension',
  })
  @IsOptional()
  @IsDateString()
  suspendedUntil?: string | null;

  @ApiPropertyOptional({ enum: ROLES, description: 'Super admins only' })
  @Optional()
  @IsIn(ROLES)
  role?: Role;
}

@ApiTags('admin · dashboard')
@ApiBearerAuth()
@MinRole('staff')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly dashboard: DashboardUseCase,
    private readonly customers: CustomersUseCases,
  ) {}

  /** Sales, orders and stock at a glance for the last `days` days (store time zone). */
  @Get('dashboard')
  overview(@Query() query: DashboardQueryDto): Promise<Dashboard> {
    return this.dashboard.execute(query.days ?? 30);
  }

  @Get('customers')
  listCustomers(@Query() query: CustomersQueryDto): Promise<Paged<CustomerSummary>> {
    return this.customers.list({ q: query.q, role: query.role }, query.page, query.limit);
  }

  @Get('customers/:id')
  customer(@Param('id', new ParseUUIDPipe()) id: string): Promise<CustomerDetail> {
    return this.customers.get(id);
  }

  @Patch('customers/:id')
  updateCustomer(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateCustomerDto,
  ): Promise<CustomerDetail> {
    return this.customers.update(actor, id, {
      membership: body.membership,
      role: body.role,
      suspendedUntil:
        body.suspendedUntil === undefined
          ? undefined
          : body.suspendedUntil === null
            ? null
            : new Date(body.suspendedUntil),
    });
  }
}
