import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { DeliveryCompaniesModule } from '../delivery-companies/delivery-companies.module.js';
import { FinanceModule } from '../finance/finance.module.js';
import { SuppliersModule } from '../suppliers/suppliers.module.js';
import { AdminDashboardController } from './dashboard/admin-dashboard.controller.js';
import { AdminDeliveryCompaniesController } from './delivery-companies/admin-delivery-companies.controller.js';
import { AdminFinanceController } from './finance/admin-finance.controller.js';
import { AdminSuppliersController } from './suppliers/admin-suppliers.controller.js';

/** Suppliers, delivery companies, finance and the dashboard. */
@Module({
  imports: [AuthModule, SuppliersModule, DeliveryCompaniesModule, FinanceModule, DashboardModule],
  controllers: [AdminSuppliersController, AdminDeliveryCompaniesController, AdminFinanceController, AdminDashboardController],
})
export class AdminPartnersApiModule {}
