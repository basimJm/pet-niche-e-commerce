import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsMongoId, Min } from 'class-validator';
import { CurrentCustomer, CustomerAuthGuard } from '../../auth/guards.js';
import { CartService, type CartSummary } from '../../cart/application/cart.service.js';
import type { Customer } from '../../customers/domain/customer.js';
import { MediaService } from '../../media/application/media.service.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { customerProductCard } from '../catalog/customer-views.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { CustomerCart, CustomerCartCleared } from './customer-cart.schemas.js';

class AddToCartDto {
  @ApiProperty() @IsMongoId() productId!: string;
  @ApiProperty({ description: 'The variant (color/size) being bought; every product has at least one.' }) @IsMongoId() variantId!: string;
  @ApiProperty({ example: 1, description: 'Units to add to what is already in the cart.' }) @Type(() => Number) @IsInt() @Min(1) quantity!: number;
}

class UpdateCartItemDto {
  @ApiProperty({ example: 2, description: 'The new total quantity of this line.' }) @Type(() => Number) @IsInt() @Min(1) quantity!: number;
}

class VariantParam {
  @ApiProperty() @IsMongoId() variantId!: string;
}

/** Every field is listed explicitly so supplier data, cost and raw stock counts can never leak. */
async function cartView(cart: CartSummary, media: MediaService) {
  const imageIds = cart.lines.flatMap((l) => [...l.product.mediaIds.slice(0, 1), ...(l.product.variants.find((v) => v.id === l.variantId)?.imageIds.slice(0, 1) ?? [])]);
  const views = await media.views(imageIds);
  return {
    items: cart.lines.map((line) => {
      const variant = line.product.variants.find((v) => v.id === line.variantId)!;
      return {
        variantId: line.variantId,
        product: customerProductCard(line.product, views),
        variant: { id: variant.id, sku: variant.sku ?? null, color: variant.color ?? null, size: variant.size ?? null, image: views.get(variant.imageIds[0] ?? '') ?? null },
        quantity: line.quantity,
        maxQuantity: line.maxQuantity,
        unitPrice: line.unitPrice,
        salePrice: line.salePrice,
        lineTotal: line.lineTotal,
        issue: line.issue,
      };
    }),
    itemCount: cart.itemCount,
    subtotal: cart.subtotal,
    minOrderValue: cart.minOrderValue,
    meetsMinimumOrder: cart.meetsMinimumOrder,
    checkoutReady: cart.checkoutReady,
  };
}

@ApiTags('Customer / Cart')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('customer/cart')
export class CustomerCartController {
  constructor(
    private readonly cart: CartService,
    private readonly media: MediaService,
  ) {}

  @Get()
  @ApiData(CustomerCart)
  @ApiOperation({ summary: 'My cart with current prices and availability (read from the database, never from search).' })
  async get(@CurrentCustomer() customer: Customer) {
    return ok(await cartView(await this.cart.get(customer.id), this.media));
  }

  @Post('items')
  @ApiData(CustomerCart, { status: 201 })
  @ApiOperation({ summary: 'Add units of a variant. Adding one that is already there increases its quantity.' })
  async add(@CurrentCustomer() customer: Customer, @Body() dto: AddToCartDto) {
    return ok(await cartView(await this.cart.add(customer.id, dto.productId, dto.variantId, dto.quantity), this.media));
  }

  @Patch('items/:variantId')
  @ApiData(CustomerCart)
  @ApiOperation({ summary: 'Set the quantity of a line.' })
  async update(@CurrentCustomer() customer: Customer, @Param() { variantId }: VariantParam, @Body() dto: UpdateCartItemDto) {
    return ok(await cartView(await this.cart.update(customer.id, variantId, dto.quantity), this.media));
  }

  @Delete('items/:variantId')
  @ApiData(CustomerCart)
  @ApiOperation({ summary: 'Remove a line.' })
  async remove(@CurrentCustomer() customer: Customer, @Param() { variantId }: VariantParam) {
    return ok(await cartView(await this.cart.remove(customer.id, variantId), this.media));
  }

  @Delete()
  @ApiData(CustomerCartCleared)
  @ApiOperation({ summary: 'Empty the cart.' })
  async clear(@CurrentCustomer() customer: Customer) {
    await this.cart.clear(customer.id);
    return ok({ cleared: true });
  }
}
