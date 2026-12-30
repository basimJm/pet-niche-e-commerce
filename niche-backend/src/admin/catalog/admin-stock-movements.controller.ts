import { z } from 'zod';
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsOptional } from 'class-validator';
import { AdminAuthGuard } from '../../auth/guards.js';
import { StockLedger } from '../../products/application/stock-ledger.js';
import { STOCK_MOVEMENT_TYPES, type StockMovementType } from '../../products/domain/stock-movement.js';
import { PaginationService } from '../../shared/application/pagination.service.js';
import { paginated } from '../../shared/presentation/http/api-result.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { PageMeta } from '../../shared/swagger/common-schemas.js';
import { AdminStockMovement } from './admin-stock-movements.schemas.js';

class StockMovementQuery extends PaginationQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsMongoId() variantId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsMongoId() orderId?: string;
  @ApiPropertyOptional({ enum: STOCK_MOVEMENT_TYPES }) @IsOptional() @IsIn(STOCK_MOVEMENT_TYPES) type?: StockMovementType;
}

@ApiTags('Admin / Stock')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('admin/stock-movements')
export class AdminStockMovementsController {
  constructor(
    private readonly ledger: StockLedger,
    private readonly pagination: PaginationService,
  ) {}

  @Get()
  @ApiData(z.array(AdminStockMovement), { meta: PageMeta })
  @ApiOperation({ summary: 'Stock ledger: every change of a variant\'s available/reserved quantity, newest first. Filter by variant, product, order or type.' })
  async list(@Query() query: StockMovementQuery) {
    const page = this.pagination.resolve(query);
    const { variantId, productId, orderId, type } = query;
    const filter = Object.fromEntries(Object.entries({ variantId, productId, orderId, type }).filter(([, v]) => v !== undefined));
    const { items, total } = await this.ledger.search(filter, page.skip, page.limit);
    return paginated(
      items.map((m) => ({
        id: m.id!,
        type: m.type,
        productId: m.productId,
        variantId: m.variantId,
        orderId: m.orderId ?? null,
        itemId: m.itemId ?? null,
        quantity: m.quantity,
        availableDelta: m.availableDelta,
        reservedDelta: m.reservedDelta,
        availableBefore: m.availableBefore,
        availableAfter: m.availableAfter,
        reservedBefore: m.reservedBefore,
        reservedAfter: m.reservedAfter,
        actor: { type: m.actor.type, id: m.actor.id ?? null },
        reason: m.reason ?? null,
        at: m.at.toISOString(),
      })),
      this.pagination.meta(page, total),
    );
  }
}
