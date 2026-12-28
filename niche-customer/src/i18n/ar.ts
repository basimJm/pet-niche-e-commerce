import { commonAr } from '@niche/core';
import type { en } from './en';

export const ar: typeof en = {
  ...commonAr,
  nav: { home: 'الرئيسية', shop: 'المتجر', cart: 'السلة', account: 'حسابي' },
  home: { bestSellers: 'الأكثر مبيعًا', newArrivals: 'وصل حديثًا', recommended: 'مقترح لك', shopNow: 'تسوّق الآن' },
  product: { addToCart: 'أضف إلى السلة', outOfStock: 'غير متوفر', from: 'ابتداءً من {price}' },
};
