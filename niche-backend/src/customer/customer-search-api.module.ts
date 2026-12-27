import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MediaModule } from '../media/media.module.js';
import { SearchModule } from '../search/search.module.js';
import { CustomerSearchController } from './search/customer-search.controller.js';

@Module({
  imports: [AuthModule, SearchModule, MediaModule],
  controllers: [CustomerSearchController],
})
export class CustomerSearchApiModule {}
