import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { MediaModule } from '../media/media.module.js';
import { ProductsModule } from '../products/products.module.js';
import { CustomerCatalogController } from './catalog/customer-catalog.controller.js';
import { CustomerLocationsController } from './locations/customer-locations.controller.js';

@Module({
  imports: [LocationsModule, CategoriesModule, ProductsModule, MediaModule],
  controllers: [CustomerLocationsController, CustomerCatalogController],
})
export class CustomerCatalogApiModule {}
