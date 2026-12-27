import { Injectable } from '@nestjs/common';
import { ProductService } from '../../products/application/product.service.js';
import { isInStock, salePrice } from '../../products/domain/pricing.js';
import type { Product } from '../../products/domain/product.js';
import { SettingsService } from '../../settings/application/settings.service.js';
import { AppError } from '../../shared/domain/app-error.js';
import { CartRepository } from './cart.repository.js';

export type CartLineIssue = 'unavailable' | 'insufficient_stock';

export interface CartLine {
  product: Product;
  variantId: string;
  quantity: number;
  unitPrice: number;
  salePrice: number;
  lineTotal: number;
  /** Most the customer can order now: the lower of stock and the per-item limit. */
  maxQuantity: number;
  issue: CartLineIssue | null;
}

export interface CartSummary {
  lines: CartLine[];
  itemCount: number;
  subtotal: number;
  minOrderValue: number;
  meetsMinimumOrder: boolean;
  /** True when every line can be ordered as it is. */
  checkoutReady: boolean;
}

@Injectable()
export class CartService {
  constructor(
    private readonly repo: CartRepository,
    private readonly products: ProductService,
    private readonly settings: SettingsService,
  ) {}

  /** Prices, availability and stock are read from MongoDB on every call. */
  async get(customerId: string, now = new Date()): Promise<CartSummary> {
    const cart = await this.repo.find(customerId);
    const [maxPerItem, minOrderValue] = await Promise.all([
      this.settings.get('cart.maxItemQuantity'),
      this.settings.get('order.minOrderValue'),
    ]);
    const found = new Map(
      (await this.products.getPublicByIds([...new Set(cart.items.map((i) => i.productId))])).map((p) => [p.id, p] as const),
    );

    const lines: CartLine[] = [];
    for (const item of cart.items) {
      const product = found.get(item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      // Products deleted, archived or without that variant any more simply drop out of the cart.
      if (!product || !variant) continue;
      const stock = isInStock(product) ? variant.quantity : 0;
      const sale = salePrice(product, now);
      const issue: CartLineIssue | null = stock === 0 ? 'unavailable' : item.quantity > stock ? 'insufficient_stock' : null;
      lines.push({
        product,
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: product.price,
        salePrice: sale,
        lineTotal: sale * item.quantity,
        maxQuantity: Math.min(stock, maxPerItem),
        issue,
      });
    }
    const orderable = lines.filter((l) => l.issue === null);
    const subtotal = orderable.reduce((sum, l) => sum + l.lineTotal, 0);
    return {
      lines,
      itemCount: orderable.reduce((sum, l) => sum + l.quantity, 0),
      subtotal,
      minOrderValue,
      meetsMinimumOrder: subtotal >= minOrderValue,
      checkoutReady: lines.length > 0 && lines.every((l) => l.issue === null) && subtotal >= minOrderValue,
    };
  }

  /** Adds `quantity` to what the cart already holds for the variant. */
  async add(customerId: string, productId: string, variantId: string, quantity: number): Promise<CartSummary> {
    const existing = (await this.repo.find(customerId)).items.find((i) => i.variantId === variantId);
    await this.setQuantity(customerId, productId, variantId, (existing?.quantity ?? 0) + quantity);
    return this.get(customerId);
  }

  /** Sets the quantity of a line that is already in the cart. */
  async update(customerId: string, variantId: string, quantity: number): Promise<CartSummary> {
    const existing = (await this.repo.find(customerId)).items.find((i) => i.variantId === variantId);
    if (!existing) throw new AppError('RESOURCE_NOT_FOUND');
    await this.setQuantity(customerId, existing.productId, variantId, quantity);
    return this.get(customerId);
  }

  async remove(customerId: string, variantId: string): Promise<CartSummary> {
    if (!(await this.repo.removeItem(customerId, variantId))) throw new AppError('RESOURCE_NOT_FOUND');
    return this.get(customerId);
  }

  /** The raw lines as saved, for checkout to validate itself. */
  async items(customerId: string) {
    return (await this.repo.find(customerId)).items;
  }

  async clear(customerId: string): Promise<void> {
    await this.repo.clear(customerId);
  }

  private async setQuantity(customerId: string, productId: string, variantId: string, quantity: number) {
    const product = await this.products.getPublic(productId);
    const variant = product.variants.find((v) => v.id === variantId);
    if (!variant) throw new AppError('CATALOG_REFERENCE_INVALID', { details: [{ field: 'variantId', rule: 'belongsToProduct' }] });
    if (!isInStock(product) || variant.quantity <= 0) throw new AppError('PRODUCT_UNAVAILABLE');
    const max = await this.settings.get('cart.maxItemQuantity');
    if (quantity > max) throw new AppError('CART_QUANTITY_LIMIT', { params: { max } });
    if (quantity > variant.quantity) throw new AppError('INSUFFICIENT_STOCK', { params: { available: variant.quantity } });
    await this.repo.setItem(customerId, product.id, variantId, quantity);
  }
}
