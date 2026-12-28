import { z } from 'zod';
import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDate, IsEnum, IsInt, IsMongoId, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested, ArrayMinSize } from 'class-validator';
import { AdminAuthGuard, CurrentAdmin } from '../../auth/guards.js';
import type { Admin } from '../../admins/domain/admin.js';
import { MediaService } from '../../media/application/media.service.js';
import { OrderService } from '../../orders/application/order.service.js';
import { ORDER_STATUSES, SUPPLIER_STATUSES, type OrderStatus, type SupplierStatus } from '../../orders/domain/order-status.js';
import { CustomerAdminService } from '../../customers/application/customer-admin.service.js';
import { adminOrderView, orderImageIds } from '../../orders/presentation/order-views.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { parseSort } from '../../shared/application/pagination.js';
import { ok, paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminOrder, AdminOrderListItem } from './admin-orders.schemas.js';

const SORT_FIELDS = { createdAt: 'createdAt', total: 'total', orderNumber: 'orderNumber', status: 'status' };

class OrderListQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ORDER_STATUSES, isArray: true }) @IsOptional() @IsEnum(ORDER_STATUSES, { each: true }) @Type(() => String) status?: OrderStatus[];
  @ApiPropertyOptional({ description: 'Start of the order number.' }) @IsOptional() @IsString() @MaxLength(40) search?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() customerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() supplierId?: string;
  @ApiPropertyOptional({ enum: ['AFTER_DELIVERY', 'DELIVERY_FAILED'] }) @IsOptional() @IsEnum(['AFTER_DELIVERY', 'DELIVERY_FAILED']) returnKind?: 'AFTER_DELIVERY' | 'DELIVERY_FAILED';
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @ApiPropertyOptional() @IsOptional() @Type(() => Date) @IsDate() to?: Date;
}

class IdParam {
  @ApiProperty({ description: 'Order id or order number.' }) @IsString() @MaxLength(40) id!: string;
}

class SupplierParam extends IdParam {
  @ApiProperty() @IsMongoId() supplierId!: string;
}

class TransitionDto {
  @ApiProperty({ enum: ORDER_STATUSES }) @IsEnum(ORDER_STATUSES) to!: OrderStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
  @ApiPropertyOptional({ description: 'Return: restore stock for items still held.' }) @IsOptional() @IsBoolean() restock?: boolean;
  @ApiPropertyOptional({ description: 'Cancel/reject/return: itemId -> restore stock or not.', type: 'object', additionalProperties: { type: 'boolean' } }) @IsOptional() @IsObject() restockItems?: Record<string, boolean>;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() companyId?: string;
  @ApiPropertyOptional({ description: 'Delivery cost of this attempt in fils.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) cost?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) trackingNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) personName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) personPhone?: string;
}

class SupplierStatusDto {
  @ApiProperty({ enum: SUPPLIER_STATUSES }) @IsEnum(SUPPLIER_STATUSES) status!: SupplierStatus;
}

class SwitchItemDto {
  @ApiProperty() @IsString() @MaxLength(40) itemId!: string;
  @ApiProperty() @IsMongoId() productId!: string;
  @ApiProperty() @IsMongoId() variantId!: string;
  @ApiPropertyOptional({ description: 'Per unit in fils; defaults to the new product\'s cost.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) supplierCost?: number;
  @ApiPropertyOptional({ description: 'Put the old item back in stock; defaults to off when its supplier declined.' }) @IsOptional() @IsBoolean() restoreOldStock?: boolean;
}

class SwitchDto {
  @ApiProperty({ type: [SwitchItemDto] }) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => SwitchItemDto) items!: SwitchItemDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

class RefundDto {
  @ApiProperty({ example: 5000, description: 'Fils returned to the customer.' }) @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000_000) amount!: number;
  @ApiPropertyOptional({ description: 'Optional fils the supplier gave back.' }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) supplierRefund?: number;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() supplierId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class ShipmentDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) cost?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) trackingNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) personName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) personPhone?: string;
}

class CorrectionDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason!: string;
  @ApiPropertyOptional({ description: 'Tell the customer about the restored status (default false).' }) @IsOptional() @IsBoolean() notify?: boolean;
}

class NotesDto {
  @ApiProperty() @IsString() @MaxLength(2000) notes!: string;
}

@ApiTags('Admin / Orders')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(
    private readonly orders: OrderService,
    private readonly media: MediaService,
    private readonly customers: CustomerAdminService,
    private readonly pagination: PaginationService,
  ) {}

  private async view(order: Parameters<typeof orderImageIds>[0][number]) {
    const customer = (await this.customers.labels([order.customerId])).get(order.customerId) ?? null;
    return ok(adminOrderView(order, await this.media.views(orderImageIds([order])), true, customer));
  }

  @Get()
  @ApiData(z.array(AdminOrderListItem), { meta: PageMeta })
  @ApiOperation({ summary: 'List orders with filters and sorting.' })
  async list(@Query() query: OrderListQuery) {
    const page = this.pagination.resolve(query);
    const sort = parseSort(query.sort, SORT_FIELDS, [{ field: 'createdAt', direction: -1 }]);
    const statuses = query.status === undefined ? undefined : Array.isArray(query.status) ? query.status : [query.status];
    const { items, total } = await this.orders.list(
      { statuses, search: query.search, customerId: query.customerId, supplierId: query.supplierId, returnKind: query.returnKind, from: query.from, to: query.to },
      page,
      sort,
    );
    const labels = await this.customers.labels(items.map((o) => o.customerId));
    return paginated(items.map((o) => adminOrderView(o, new Map(), false, labels.get(o.customerId) ?? null)), this.pagination.meta(page, total));
  }

  @Get(':id')
  @ApiData(AdminOrder)
  @ApiOperation({ summary: 'Full order detail with timeline, suppliers, costs and refunds.' })
  async get(@Param() { id }: IdParam) {
    return this.view(await this.orders.get(id));
  }

  @Post(':id/transition')
  @ApiData(AdminOrder, { status: 201 })
  @ApiOperation({ summary: 'Move the order to another status (see the state table in docs/api/order-state-machine.md).' })
  async transition(@CurrentAdmin() admin: Admin, @Param() { id }: IdParam, @Body() { to, ...input }: TransitionDto) {
    return this.view(await this.orders.transition((await this.orders.get(id)).id, admin.id, to, input));
  }

  @Patch(':id/suppliers/:supplierId')
  @ApiData(AdminOrder)
  @ApiOperation({ summary: 'Advance one supplier fulfillment one step, or mark it DECLINED.' })
  async supplier(@CurrentAdmin() admin: Admin, @Param() { id, supplierId }: SupplierParam, @Body() dto: SupplierStatusDto) {
    return this.view(await this.orders.updateSupplier((await this.orders.get(id)).id, admin.id, supplierId, dto.status));
  }

  @Post(':id/switch-supplier')
  @ApiData(AdminOrder, { status: 201 })
  @ApiOperation({ summary: 'Move items to another product/supplier without changing the customer price.' })
  async switch(@CurrentAdmin() admin: Admin, @Param() { id }: IdParam, @Body() dto: SwitchDto) {
    return this.view(await this.orders.switchSuppliers((await this.orders.get(id)).id, admin.id, dto.items, dto.reason));
  }

  @Post(':id/refunds')
  @ApiData(AdminOrder, { status: 201 })
  @ApiOperation({ summary: 'Record a full or partial refund; total refunds never exceed the amount paid.' })
  async refund(@CurrentAdmin() admin: Admin, @Param() { id }: IdParam, @Body() dto: RefundDto) {
    return this.view(await this.orders.recordRefund((await this.orders.get(id)).id, admin.id, dto));
  }

  @Patch(':id/shipment')
  @ApiData(AdminOrder)
  @ApiOperation({ summary: 'Update the current delivery attempt (cost, carrier tracking number, delivery person).' })
  async shipment(@CurrentAdmin() admin: Admin, @Param() { id }: IdParam, @Body() dto: ShipmentDto) {
    return this.view(await this.orders.updateShipment((await this.orders.get(id)).id, admin.id, dto));
  }

  @Post(':id/correct-status')
  @ApiData(AdminOrder, { status: 201 })
  @ApiOperation({ summary: 'Undo the last status change, with a required reason. Not for CANCELLED or REJECTED.' })
  async correct(@CurrentAdmin() admin: Admin, @Param() { id }: IdParam, @Body() dto: CorrectionDto) {
    return this.view(await this.orders.correctLastStatus((await this.orders.get(id)).id, admin.id, dto.reason, dto.notify ?? false));
  }

  @Patch(':id/notes')
  @ApiData(AdminOrder)
  @ApiOperation({ summary: 'Set the internal notes (never shown to customers).' })
  async notes(@Param() { id }: IdParam, @Body() dto: NotesDto) {
    return this.view(await this.orders.setNotes((await this.orders.get(id)).id, dto.notes));
  }
}
