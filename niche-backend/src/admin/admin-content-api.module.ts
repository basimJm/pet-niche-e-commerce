import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BannersModule } from '../banners/banners.module.js';
import { MediaModule } from '../media/media.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PagesModule } from '../pages/pages.module.js';
import { ReviewsModule } from '../reviews/reviews.module.js';
import { AdminBannersController } from './content/admin-banners.controller.js';
import { AdminPagesController } from './content/admin-pages.controller.js';
import { AdminNotificationsController } from './notifications/admin-notifications.controller.js';
import { AdminReviewsController } from './reviews/admin-reviews.controller.js';

@Module({
  imports: [AuthModule, ReviewsModule, NotificationsModule, BannersModule, PagesModule, MediaModule],
  controllers: [AdminReviewsController, AdminNotificationsController, AdminBannersController, AdminPagesController],
})
export class AdminContentApiModule {}
