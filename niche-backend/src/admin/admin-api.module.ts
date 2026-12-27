import { Module } from '@nestjs/common';
import { AdminAccountApiModule } from './admin-account-api.module.js';
import { AdminContentApiModule } from './admin-content-api.module.js';
import { AdminPartnersApiModule } from './admin-partners-api.module.js';
import { AdminOutboxApiModule } from './admin-outbox-api.module.js';
import { AdminOrdersApiModule } from './admin-orders-api.module.js';
import { AdminSearchApiModule } from './admin-search-api.module.js';
import { AdminSettingsApiModule } from './admin-settings-api.module.js';
import { AdminCatalogApiModule } from './catalog-api.module.js';

/** Aggregates every admin controller module (`/api/v1/admin/*`). */
@Module({ imports: [AdminAccountApiModule, AdminCatalogApiModule, AdminContentApiModule, AdminOrdersApiModule, AdminOutboxApiModule, AdminPartnersApiModule, AdminSearchApiModule, AdminSettingsApiModule] })
export class AdminApiModule {}
