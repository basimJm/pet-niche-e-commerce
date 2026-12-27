import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CartModule } from '../cart/cart.module.js';
import { MediaModule } from '../media/media.module.js';
import { WishlistModule } from '../wishlist/wishlist.module.js';
import { CustomerCartController } from './cart/customer-cart.controller.js';
import { CustomerWishlistController } from './wishlist/customer-wishlist.controller.js';

@Module({
  imports: [AuthModule, CartModule, WishlistModule, MediaModule],
  controllers: [CustomerCartController, CustomerWishlistController],
})
export class CustomerShoppingApiModule {}
