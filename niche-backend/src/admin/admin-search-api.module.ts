import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProductsModule } from '../products/products.module.js';
import { SearchModule } from '../search/search.module.js';
import { AdminSearchController } from './search/admin-search.controller.js';

@Module({
  imports: [AuthModule, SearchModule, ProductsModule],
  controllers: [AdminSearchController],
})
export class AdminSearchApiModule {}
