import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BannersModule } from '../banners/banners.module.js';
import { MediaModule } from '../media/media.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PagesModule } from '../pages/pages.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { CustomerContentController } from './content/customer-content.controller.js';
import { CustomerNotificationsController } from './notifications/customer-notifications.controller.js';
import { CustomerReviewsController } from './reviews/customer-reviews.controller.js';

@Module({
  imports: [AuthModule, ReviewsModule, NotificationsModule, BannersModule, PagesModule, MediaModule],
  controllers: [CustomerReviewsController, CustomerNotificationsController, CustomerContentController],
})
export class CustomerContentApiModule {}
