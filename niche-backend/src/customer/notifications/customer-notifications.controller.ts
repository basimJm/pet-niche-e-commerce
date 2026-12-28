import { Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import type { Customer } from '../../customers/domain/customer.js';
import { NotificationService } from '../../notifications/notification.service.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { AppError } from '../../shared/domain/app-error.js';
import { IdParam } from '../../admin/catalog/catalog.dto.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { QueryBoolean } from '../../shared/presentation/http/query-boolean.js';
import { IsOptional } from 'class-validator';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { pageMetaWith } from '../../shared/swagger/common-schemas.js';
import { CustomerNotification, CustomerNotificationRead, CustomerNotificationsMarked, CustomerUnreadCount } from './customer-notifications.schemas.js';

class NotificationListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Only unread notifications.' }) @IsOptional() @QueryBoolean() unread?: boolean;
}

@ApiTags('Customer / Notifications')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('customer/notifications')
export class CustomerNotificationsController {
  constructor(
    private readonly notifications: NotificationService,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(CustomerNotification), { meta: pageMetaWith({ unread: z.number().int() }) })
  @ApiOperation({ summary: 'My notifications, newest first. `meta.unread` is the unread count.' })
  async list(@CurrentCustomer() customer: Customer, @Query() q: NotificationListQuery) {
    const page = this.pagination.resolve(q);
    const [{ items, total }, unread] = await Promise.all([
      this.notifications.list(customer.id, { unread: q.unread }, page),
      this.notifications.unreadCount(customer.id),
    ]);
    const result = paginated(items, this.pagination.meta(page, total));
    return ok(result.data, { meta: { ...result.meta, unread } });
  }

  @Get('unread-count')
  @ApiData(CustomerUnreadCount)
  @ApiOperation({ summary: 'Number of unread notifications.' })
  async unread(@CurrentCustomer() customer: Customer) {
    return ok({ unread: await this.notifications.unreadCount(customer.id) });
  }

  @Post('read-all')
  @HttpCode(200)
  @ApiData(CustomerNotificationsMarked)
  @ApiOperation({ summary: 'Mark all my notifications as read.' })
  async readAll(@CurrentCustomer() customer: Customer) {
    return ok({ updated: await this.notifications.markAllRead(customer.id) });
  }

  @Post(':id/read')
  @HttpCode(200)
  @ApiData(CustomerNotificationRead)
  @ApiOperation({ summary: 'Mark one of my notifications as read.' })
  async read(@CurrentCustomer() customer: Customer, @Param() { id }: IdParam) {
    if (!(await this.notifications.markRead(customer.id, id))) throw new AppError('RESOURCE_NOT_FOUND');
    return ok({ id, read: true });
  }
}
