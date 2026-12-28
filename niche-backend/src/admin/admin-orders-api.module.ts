import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MediaModule } from '../media/media.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { AdminOrdersController } from './orders/admin-orders.controller.js';

@Module({ imports: [AuthModule, OrdersModule, MediaModule, CustomersModule], controllers: [AdminOrdersController] })
export class AdminOrdersApiModule {}
