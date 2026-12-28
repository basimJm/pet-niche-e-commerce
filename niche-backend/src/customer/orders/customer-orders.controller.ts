import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsMongoId, IsOptional, IsString, Min, MaxLength, ValidateNested, IsIn } from 'class-validator';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import type { Customer } from '../../customers/domain/customer.js';
import { MediaService } from '../../media/application/media.service.js';
import { OrderCheckoutService } from '../../orders/application/order-checkout.service.js';
import { OrderService } from '../../orders/application/order.service.js';
import { ORDER_STATUSES, type OrderStatus } from '../../orders/domain/order-status.js';
import { customerOrderView, orderImageIds } from '../../orders/presentation/order-views.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { RateLimit } from '../../shared/presentation/http/rate-limit.guard.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { z } from 'zod';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { CustomerOrder, CustomerOrderSummary } from './customer-orders.schemas.js';

class BuyNowDto {
  @ApiProperty() @IsMongoId() productId!: string;
  @ApiProperty() @IsMongoId() variantId!: string;
  @ApiProperty({ example: 1 }) @Type(() => Number) @IsInt() @Min(1) quantity!: number;
}

class ConfirmOrderDto {
  @ApiProperty({ description: 'One of the customer\'s saved addresses.' }) @IsMongoId() addressId!: string;
  @ApiPropertyOptional({ type: BuyNowDto, description: 'Order only this item and leave the cart untouched.' }) @IsOptional() @ValidateNested() @Type(() => BuyNowDto) buyNow?: BuyNowDto;
  @ApiPropertyOptional({ description: 'Total in fils the customer saw; refused with ORDER_TOTAL_CHANGED when it differs.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) expectedTotal?: number;
}

class OrderListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Active = still in progress; closed = finished.', enum: ['active', 'closed'] })
  @IsOptional() @IsIn(['active', 'closed']) group?: 'active' | 'closed';
}

class OrderParam {
  @ApiProperty({ description: 'Order id or order number (e.g. ORD-000123).' }) @IsString() @MaxLength(40) idOrNumber!: string;
}

const CLOSED: OrderStatus[] = ['DELIVERED', 'CANCELLED', 'REJECTED', 'RETURNED', 'REFUNDED'];
const SORT_FIELDS = { createdAt: 'createdAt', total: 'total' };

@ApiTags('Customer / Orders')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('customer/orders')
export class CustomerOrdersController {
  constructor(
    private readonly checkout: OrderCheckoutService,
    private readonly orders: OrderService,
    private readonly media: MediaService,
    private readonly pagination: PaginationService,
  ) {}

  @Post()
  @RateLimit('ORDER')
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Unique per order attempt; repeating it returns the same order.' })
  @ApiData(CustomerOrder, { status: 201 })
  @ApiOperation({ summary: 'Confirm an order from the cart (or a buy-now item).' })
  async confirm(@CurrentCustomer() customer: Customer, @Body() dto: ConfirmOrderDto, @Headers('idempotency-key') key?: string) {
    const trimmed = key?.trim();
    if (!trimmed || trimmed.length > 100) throw new AppError('IDEMPOTENCY_KEY_REQUIRED');
    const order = await this.checkout.confirm(customer.id, dto, trimmed);
    return ok(customerOrderView(order, await this.media.views(orderImageIds([order])), true));
  }

  @Get()
  @ApiData(z.array(CustomerOrderSummary), { meta: PageMeta })
  @ApiOperation({ summary: 'My orders, newest first.' })
  async list(@CurrentCustomer() customer: Customer, @Query() query: OrderListQuery) {
    const page = this.pagination.resolve(query);
    const sort = parseSort(query.sort, SORT_FIELDS, [{ field: 'createdAt', direction: -1 }]);
    const statuses = query.group === 'closed' ? CLOSED : query.group === 'active' ? ORDER_STATUSES.filter((s) => !CLOSED.includes(s)) : undefined;
    const { items, total } = await this.orders.listForCustomer(customer.id, statuses, page, sort);
    const views = await this.media.views(orderImageIds(items));
    return paginated(items.map((o) => customerOrderView(o, views, false)), this.pagination.meta(page, total));
  }

  @Get(':idOrNumber')
  @ApiData(CustomerOrder)
  @ApiOperation({ summary: 'One of my orders, with its tracking timeline.' })
  async get(@CurrentCustomer() customer: Customer, @Param() { idOrNumber }: OrderParam) {
    const order = await this.orders.getForCustomer(customer.id, idOrNumber);
    return ok(customerOrderView(order, await this.media.views(orderImageIds([order])), true));
  }

  @Post(':idOrNumber/cancel')
  @ApiData(CustomerOrder, { status: 201 })
  @ApiOperation({ summary: 'Cancel my order. Refused once any supplier started preparing.' })
  async cancel(@CurrentCustomer() customer: Customer, @Param() { idOrNumber }: OrderParam) {
    const order = await this.orders.cancelByCustomer(customer.id, idOrNumber);
    return ok(customerOrderView(order, await this.media.views(orderImageIds([order])), true));
  }
}
