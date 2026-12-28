import { Injectable } from '@nestjs/common';
import { OrderRepository } from '../../orders/application/order.repository.js';
import { ProductService } from '../../products/application/product.service.js';
import type { Product } from '../../products/domain/product.js';
import { SettingsService } from '../../settings/application/settings.service.js';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { WishlistService } from '../../wishlist/application/wishlist.service.js';

const DAY_MS = 86_400_000;

/** Home-page product lists: best sellers and recommended. */
@Injectable()
export class CatalogHomeService {
  constructor(
    private readonly config: AppConfig,
    private readonly orders: OrderRepository,
    private readonly products: ProductService,
    private readonly wishlist: WishlistService,
    private readonly settings: SettingsService,
  ) {}

  /** Published products ranked by units in orders delivered during the configured window. */
  async bestSellers(now = new Date()): Promise<Product[]> {
    const days = await this.settings.get('catalog.bestSellersWindowDays');
    const max = this.config.get('BEST_SELLERS_MAX_ITEMS');
    // Unpublished products are skipped after ranking, so read a few extra rows to still fill the list.
    const ranked = await this.orders.deliveredQuantities(new Date(now.getTime() - days * DAY_MS), max * 2);
    return (await this.products.getPublicByIds(ranked.map((r) => r.productId))).slice(0, max);
  }

  /**
   * Products the admin flagged as recommended. For a signed-in customer the list is topped up, up
   * to the limit, with newest products from the categories of their past orders and wishlist.
   */
  async recommended(customerId?: string): Promise<Product[]> {
    const max = this.config.get('RECOMMENDED_MAX_ITEMS');
    const page = { page: 1, limit: max, skip: 0 };
    const newestFirst = [{ field: 'createdAt', direction: -1 as const }];
    const flagged = (await this.products.listPublic({ isRecommended: true }, page, newestFirst)).items;
    if (!customerId || flagged.length >= max) return flagged;

    const [ordered, wished] = await Promise.all([this.orders.orderedProductIds(customerId), this.wishlist.productIds(customerId)]);
    const known = await this.products.getPublicByIds([...new Set([...ordered, ...wished])]);
    const categoryIds = [...new Set(known.map((p) => p.categoryId))];
    if (!categoryIds.length) return flagged;

    const fill = await this.products.listPublic(
      { categoryIds, excludeIds: flagged.map((p) => p.id) },
      { page: 1, limit: max - flagged.length, skip: 0 },
      newestFirst,
    );
    return [...flagged, ...fill.items];
  }
}
