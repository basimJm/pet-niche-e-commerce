import { Injectable } from '@nestjs/common';
import { Outbox } from '../../shared/application/outbox.js';
import { PRODUCT_CHANGED_EVENT, ProductChangeNotifier } from '../application/product-change-notifier.js';

@Injectable()
export class OutboxProductChangeNotifier extends ProductChangeNotifier {
  constructor(private readonly outbox: Outbox) {
    super();
  }

  productChanged(productId: string): Promise<void> {
    return this.outbox.append(PRODUCT_CHANGED_EVENT, productId);
  }
}
