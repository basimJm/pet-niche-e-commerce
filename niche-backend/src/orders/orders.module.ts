import { BullModule, InjectQueue } from '@nestjs/bullmq';
import { Module, type OnModuleInit } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import type { Queue } from 'bullmq';
import { AddressesModule } from '../addresses/addresses.module.js';
import { CartModule } from '../cart/cart.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ProductsModule } from '../products/products.module.js';
import { FailureAlerts } from '../shared/infrastructure/alerts/failure-alerts.js';
import { OutboxPublishers } from '../shared/infrastructure/outbox/outbox-dispatcher.js';
import { ORDERS_QUEUE } from '../shared/infrastructure/queue/queue-names.js';
import { DeliveryCompanyDirectory, IdempotencyStore, OrderRepository } from './application/order.repository.js';
import { OrderCheckoutService } from './application/order-checkout.service.js';
import { OrderService } from './application/order.service.js';
import { OrderWorkflow } from './application/order-workflow.js';
import { MongoDeliveryCompanyDirectory } from './infrastructure/mongo-delivery-company-directory.js';
import { MongoIdempotencyStore, MongoOrderRepository } from './infrastructure/mongo-order.repository.js';
import { OrderEventsPublisher } from './infrastructure/order-events.publisher.js';
import { OrderProcessor } from './infrastructure/order.processor.js';
import { IdempotencyDoc, IdempotencySchema, OrderDoc, OrderSchema } from './infrastructure/order.schema.js';

@Module({
  imports: [
    ProductsModule,
    CartModule,
    AddressesModule,
    LocationsModule,
    NotificationsModule,
    BullModule.registerQueue({ name: ORDERS_QUEUE }),
    MongooseModule.forFeature([
      { name: OrderDoc.name, schema: OrderSchema },
      { name: IdempotencyDoc.name, schema: IdempotencySchema },
    ]),
  ],
  providers: [
    OrderWorkflow,
    OrderCheckoutService,
    OrderService,
    OrderProcessor,
    OrderEventsPublisher,
    FailureAlerts,
    { provide: OrderRepository, useClass: MongoOrderRepository },
    { provide: IdempotencyStore, useClass: MongoIdempotencyStore },
    { provide: DeliveryCompanyDirectory, useClass: MongoDeliveryCompanyDirectory },
  ],
  exports: [OrderService, OrderCheckoutService, OrderRepository],
})
export class OrdersModule implements OnModuleInit {
  constructor(
    private readonly publishers: OutboxPublishers,
    private readonly publisher: OrderEventsPublisher,
    @InjectQueue(ORDERS_QUEUE) _queue: Queue,
  ) {}

  onModuleInit() {
    this.publishers.register(this.publisher);
  }
}
