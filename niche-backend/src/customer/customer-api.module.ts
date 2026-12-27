import { Module } from '@nestjs/common';
import { CustomerAccountApiModule } from './customer-account-api.module.js';
import { CustomerOrdersApiModule } from './customer-orders-api.module.js';
import { CustomerSearchApiModule } from './customer-search-api.module.js';
import { CustomerShoppingApiModule } from './customer-shopping-api.module.js';
import { CustomerContentApiModule } from './customer-content-api.module.js';
import { CustomerCatalogApiModule } from './customer-catalog-api.module.js';

/** Aggregates every customer-facing controller module (`/api/v1/customer/*`). */
@Module({ imports: [CustomerAccountApiModule, CustomerCatalogApiModule, CustomerContentApiModule, CustomerOrdersApiModule, CustomerSearchApiModule, CustomerShoppingApiModule] })
export class CustomerApiModule {}
