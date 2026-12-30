import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CategoriesModule } from '../categories/categories.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { MediaModule } from '../media/media.module.js';
import { ProductsModule } from '../products/products.module.js';
import { AdminCategoriesController } from './catalog/admin-categories.controller.js';
import { AdminStockMovementsController } from './catalog/admin-stock-movements.controller.js';
import { AdminProductsController } from './catalog/admin-products.controller.js';
import { AdminLocationsController } from './locations/admin-locations.controller.js';
import { AdminMediaController } from './media/admin-media.controller.js';
import { SingleFileInterceptor } from './media/upload.interceptor.js';

@Module({
  imports: [AuthModule, LocationsModule, CategoriesModule, ProductsModule, MediaModule],
  controllers: [AdminLocationsController, AdminCategoriesController, AdminProductsController, AdminStockMovementsController, AdminMediaController],
  providers: [SingleFileInterceptor],
})
export class AdminCatalogApiModule {}
