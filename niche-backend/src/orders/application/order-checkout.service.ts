import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AddressService } from '../../addresses/application/address.service.js';
import { CartService } from '../../cart/application/cart.service.js';
import { LocationService } from '../../locations/application/location.service.js';
import { ProductService } from '../../products/application/product.service.js';
import { isInStock, salePrice } from '../../products/domain/pricing.js';
import type { Product } from '../../products/domain/product.js';
import { SettingsService } from '../../settings/application/settings.service.js';
import { Outbox } from '../../shared/application/outbox.js';
import { UNIT_OF_WORK, type UnitOfWork } from '../../shared/application/unit-of-work.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import type { Order, OrderItem } from '../domain/order.js';
import { newId } from '../domain/order-plans.js';
import { customerStatus } from '../domain/order-status.js';
import { IdempotencyStore, OrderRepository } from './order.repository.js';
import { ORDER_CONFIRMED_EVENT } from './order-workflow.js';

export interface BuyNowInput {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface ConfirmOrderInput {
  addressId: string;
  /** Present for "buy now": order just this item and leave the cart alone. */
  buyNow?: BuyNowInput;
  /** Total the customer saw; a different server total is refused so nobody pays an unexpected price. */
  expectedTotal?: number;
}

interface RequestedLine {
  productId: string;
  variantId: string;
  quantity: number;
}

@Injectable()
export class OrderCheckoutService {
  constructor(
    private readonly config: AppConfig,
    private readonly repo: OrderRepository,
    private readonly idempotency: IdempotencyStore,
    private readonly cart: CartService,
    private readonly products: ProductService,
    private readonly addresses: AddressService,
    private readonly locations: LocationService,
    private readonly settings: SettingsService,
    private readonly outbox: Outbox,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  /**
   * Confirms an order in ONE transaction: re-validates price, availability and fee, takes the stock
   * conditionally, creates the order, clears the cart and writes the outbox event. A repeated
   * request with the same Idempotency-Key returns the original order.
   */
  async confirm(customerId: string, input: ConfirmOrderInput, idempotencyKey: string, now = new Date()): Promise<Order> {
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ a: input.addressId, b: input.buyNow ?? null, t: input.expectedTotal ?? null }))
      .digest('hex');
    const replay = await this.replayOf(customerId, idempotencyKey, requestHash);
    if (replay) return replay;

    const orderNumber = await this.repo.nextNumber();
    try {
      return await this.uow.run(async () => {
        const order = await this.build(customerId, input, orderNumber, now);
        const created = await this.repo.create(order);
        await this.products.adjustStock(
          created.items.map((item) => ({
            productId: item.fulfillProductId,
            variantId: item.fulfillVariantId,
            delta: -item.quantity,
            reservedDelta: item.quantity,
            type: 'reserve' as const,
            itemId: item.id,
          })),
          { orderId: created.id, actor: { type: 'customer', id: customerId } },
        );
        if (!input.buyNow) await this.cart.clear(customerId);
        await this.outbox.append(ORDER_CONFIRMED_EVENT, created.id, { orderId: created.id, orderNumber: created.orderNumber });
        const ttlMs = this.config.get('IDEMPOTENCY_TTL_HOURS') * 3_600_000;
        await this.idempotency.save(customerId, idempotencyKey, { requestHash, orderId: created.id }, new Date(now.getTime() + ttlMs));
        return created;
      });
    } catch (error) {
      // A parallel request with the same key committed first (it may even have taken the last unit,
      // so this one can fail with any error): return its order instead of failing.
      const replayed = await this.replayOf(customerId, idempotencyKey, requestHash).catch(() => null);
      if (replayed) return replayed;
      throw error;
    }
  }

  private async replayOf(customerId: string, key: string, requestHash: string): Promise<Order | null> {
    const record = await this.idempotency.find(customerId, key);
    if (!record) return null;
    if (record.requestHash !== requestHash) throw new AppError('IDEMPOTENCY_KEY_REUSED');
    return this.repo.findById(record.orderId);
  }

  private async build(customerId: string, input: ConfirmOrderInput, orderNumber: string, now: Date): Promise<Omit<Order, 'id' | 'createdAt' | 'updatedAt'>> {
    const address = await this.addresses.get(customerId, input.addressId);
    const [area, city] = await Promise.all([this.locations.getArea(address.areaId), this.locations.getCity(address.cityId)]);
    if (!area.isActive || !city.isActive) throw new AppError('LOCATION_INVALID');

    const requested: RequestedLine[] = input.buyNow ? [input.buyNow] : await this.cart.items(customerId);
    if (requested.length === 0) throw new AppError('CART_EMPTY');
    const maxQuantity = await this.settings.get('cart.maxItemQuantity');
    const found = new Map((await this.products.getPublicByIds([...new Set(requested.map((r) => r.productId))])).map((p) => [p.id, p] as const));

    const items: OrderItem[] = requested.map((line) => this.toItem(line, found.get(line.productId), maxQuantity, now));
    const grossAmount = items.reduce((sum, i) => sum + i.originalPrice * i.quantity, 0);
    const subtotal = items.reduce((sum, i) => sum + i.salePrice * i.quantity, 0);
    const minimum = await this.settings.get('order.minOrderValue');
    if (subtotal < minimum) throw new AppError('ORDER_MIN_VALUE_NOT_MET', { params: { min: minimum } });
    const total = subtotal + area.deliveryFee;
    if (input.expectedTotal !== undefined && input.expectedTotal !== total) throw new AppError('ORDER_TOTAL_CHANGED');

    return {
      orderNumber,
      customerId,
      status: 'NEW',
      customerRank: 0,
      preparationStarted: false,
      version: 0,
      items,
      suppliers: [...new Set(items.map((i) => i.supplierId))].map((supplierId) => ({ supplierId, status: null })),
      address: {
        recipientName: address.recipientName,
        phone: address.phone,
        countryCode: address.countryCode,
        cityId: address.cityId,
        areaId: address.areaId,
        cityName: city.name,
        areaName: area.name,
        street: address.street,
        building: address.building,
        apartment: address.apartment,
        deliveryNotes: address.deliveryNotes,
      },
      source: input.buyNow ? 'buy_now' : 'cart',
      grossAmount,
      discountAmount: grossAmount - subtotal,
      subtotal,
      deliveryFee: area.deliveryFee,
      total,
      notes: '',
      deliveryAttempts: [],
      refunds: [],
      returnKind: null,
      refundedReturnUsed: false,
      deliveredAt: null,
      timeline: [
        { id: newId(), at: now, actor: { type: 'customer', id: customerId }, kind: 'CREATED', to: 'NEW', customerStatus: customerStatus('NEW', 0) },
      ],
    };
  }

  private toItem(line: RequestedLine, product: Product | undefined, maxQuantity: number, now: Date): OrderItem {
    const variant = product?.variants.find((v) => v.id === line.variantId);
    if (!product || !variant) throw new AppError('PRODUCT_UNAVAILABLE');
    if (!isInStock(product) || variant.quantity <= 0 || !product.supplierId) throw new AppError('PRODUCT_UNAVAILABLE');
    if (line.quantity > maxQuantity) throw new AppError('CART_QUANTITY_LIMIT', { params: { max: maxQuantity } });
    if (line.quantity > variant.quantity) throw new AppError('INSUFFICIENT_STOCK', { params: { available: variant.quantity } });
    return {
      id: newId(),
      productId: product.id,
      variantId: variant.id,
      name: product.name,
      variantLabel: { sku: variant.sku, color: variant.color?.name, size: variant.size },
      imageId: variant.imageIds[0] ?? product.mediaIds[0],
      quantity: line.quantity,
      originalPrice: product.price,
      salePrice: salePrice(product, now),
      fulfillProductId: product.id,
      fulfillVariantId: variant.id,
      supplierId: product.supplierId,
      supplierCost: product.supplierCost,
      stockHeld: true,
      stockReserved: true,
      switches: [],
    };
  }
}
