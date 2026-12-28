import { Injectable } from '@nestjs/common';
import { Outbox } from '../../shared/application/outbox.js';
import { FrontendRevalidation } from '../../shared/infrastructure/revalidation/frontend-revalidation.js';
import { PRODUCT_CHANGED_EVENT, ProductChangeNotifier } from '../application/product-change-notifier.js';

@Injectable()
export class OutboxProductChangeNotifier extends ProductChangeNotifier {
  constructor(
    private readonly outbox: Outbox,
    private readonly revalidation: FrontendRevalidation,
  ) {
    super();
  }

  async productChanged(productId: string): Promise<void> {
    await this.outbox.append(PRODUCT_CHANGED_EVENT, productId);
    await this.revalidation.request('products');
  }
}
