import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MediaModule } from '../media/media.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { CustomerOrdersController } from './orders/customer-orders.controller.js';

@Module({ imports: [AuthModule, OrdersModule, MediaModule], controllers: [CustomerOrdersController] })
export class CustomerOrdersApiModule {}
