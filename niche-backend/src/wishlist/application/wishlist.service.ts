import { Injectable } from '@nestjs/common';
import { ProductService } from '../../products/application/product.service.js';
import type { Product } from '../../products/domain/product.js';
import type { PageRequest } from '../../shared/application/pagination.js';
import { AppError } from '../../shared/domain/app-error.js';
import { WishlistRepository } from './wishlist.repository.js';

@Injectable()
export class WishlistService {
  constructor(
    private readonly repo: WishlistRepository,
    private readonly products: ProductService,
  ) {}

  async add(customerId: string, productId: string): Promise<void> {
    const product = await this.products.getPublic(productId);
    await this.repo.add(customerId, product.id);
  }

  async remove(customerId: string, productId: string): Promise<void> {
    if (!(await this.repo.remove(customerId, productId))) throw new AppError('RESOURCE_NOT_FOUND');
  }

  /** Published products only: archived or deleted ones stay saved but are not shown. */
  async list(customerId: string, page: PageRequest): Promise<{ items: Product[]; total: number }> {
    const { ids, total } = await this.repo.list(customerId, page.skip, page.limit);
    return { items: await this.products.getPublicByIds(ids), total };
  }

  productIds(customerId: string): Promise<string[]> {
    return this.repo.allProductIds(customerId);
  }
}
