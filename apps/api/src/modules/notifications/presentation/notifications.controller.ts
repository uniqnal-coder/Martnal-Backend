import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../../core/presentation/page.dto';
import { Trim } from '../../../core/presentation/validation';
import type { AuthUser } from '../../auth/domain/auth-user';
import { CurrentUser } from '../../auth/presentation/decorators/current-user.decorator';
import { MinRole } from '../../auth/presentation/decorators/roles.decorator';
import { NotificationsUseCases } from '../application/notifications.use-cases';
import type { NotificationPage } from '../domain/notification';

export class BroadcastDto {
  @ApiProperty({ maxLength: 120, example: 'Weekend sale' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title!: string;

  @ApiProperty({ maxLength: 1000, example: '20% off all brake parts until Sunday.' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  body!: string;
}

@ApiTags('me')
@ApiBearerAuth()
@Controller('me/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsUseCases) {}

  /** Newest first, with how many are unread. */
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: PageQueryDto): Promise<NotificationPage> {
    return this.notifications.list(user.id, query.page, query.limit);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  readAll(@CurrentUser() user: AuthUser): Promise<void> {
    return this.notifications.markAllRead(user.id);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  read(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.notifications.markRead(user.id, id);
  }
}

@ApiTags('admin · notifications')
@ApiBearerAuth()
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notifications: NotificationsUseCases) {}

  /** Sends a promo notification to every customer. */
  @Post()
  @MinRole('admin')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  broadcast(@Body() body: BroadcastDto): Promise<{ sent: number }> {
    return this.notifications.broadcast(body.title, body.body);
  }
}
