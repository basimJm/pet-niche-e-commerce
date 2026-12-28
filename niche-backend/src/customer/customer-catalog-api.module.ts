import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { MediaModule } from '../media/media.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { ProductsModule } from '../products/products.module.js';
import { WishlistModule } from '../wishlist/wishlist.module.js';
import { CatalogHomeService } from './catalog/catalog-home.service.js';
import { CustomerCatalogController } from './catalog/customer-catalog.controller.js';
import { CustomerLocationsController } from './locations/customer-locations.controller.js';

@Module({
  imports: [AuthModule, LocationsModule, CategoriesModule, ProductsModule, MediaModule, OrdersModule, WishlistModule],
  providers: [CatalogHomeService],
  controllers: [CustomerLocationsController, CustomerCatalogController],
})
export class CustomerCatalogApiModule {}
