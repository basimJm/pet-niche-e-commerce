import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { DashboardService } from './dashboard.service.js';

@Module({ imports: [FinanceModule, OrdersModule], providers: [DashboardService], exports: [DashboardService] })
export class DashboardModule {}
