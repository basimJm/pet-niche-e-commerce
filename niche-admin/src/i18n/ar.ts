import { commonAr } from '@niche/core';
import type { en } from './en';

export const ar: typeof en = {
  ...commonAr,
  admin: {
    nav: {
      dashboard: 'لوحة التحكم',
      orders: 'الطلبات',
      products: 'المنتجات',
      categories: 'التصنيفات',
      media: 'الوسائط',
      customers: 'العملاء',
      suppliers: 'الموردون',
      delivery: 'شركات التوصيل',
      finance: 'المالية',
      locations: 'المواقع',
      reviews: 'التقييمات',
      notifications: 'الإشعارات',
      banners: 'البانرات',
      pages: 'الصفحات',
      settings: 'الإعدادات',
      system: 'النظام',
    },
    login: { title: 'تسجيل الدخول', email: 'البريد الإلكتروني', password: 'كلمة المرور', submit: 'دخول' },
    dashboard: { title: 'لوحة التحكم', empty: 'لا توجد بيانات لهذه الفترة بعد' },
  },
};
