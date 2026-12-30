import { commonAr } from '@niche/core';
import type { en } from './en';

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

export const ar: Shape<typeof en> = {
  ...commonAr,
  nav: {
    home: 'الرئيسية', shop: 'المتجر', cart: 'السلة', account: 'حسابي', main: 'القائمة الرئيسية', mobile: 'تنقل سريع', wishlist: 'المفضلة',
    notifications: 'الإشعارات', login: 'تسجيل الدخول', orders: 'الطلبات', search: 'بحث', menu: 'القائمة',
  },
  home: { bestSellers: 'الأكثر مبيعاً', newArrivals: 'وصل حديثاً', recommended: 'مختارات لك', shopNow: 'تسوّق الآن', categories: 'تسوّق حسب الحيوان', seeAll: 'عرض الكل', heroTitle: 'كل ما يحبه حيوانك الأليف', heroSubtitle: 'طعام وألعاب وراحة، مختارة بعناية.', heroEyebrow: 'مستلزمات الحيوانات، بعناية', browse: 'استكشف الأقسام', shopByCategory: 'تسوّق حسب القسم', viewAll: 'عرض الكل',
    valueDeliveryTitle: 'يصلك حتى الباب', valueDeliveryText: 'توصيل سريع في أنحاء المملكة.', valueCodTitle: 'الدفع عند الاستلام', valueCodText: 'ادفع نقداً عند التسليم، دون بطاقة.',
    valueQualityTitle: 'مختارة بعناية', valueQualityText: 'طعام وألعاب وراحة نثق بها لحيواناتنا نحن.', },
  product: {
    addToCart: 'أضف إلى السلة', outOfStock: 'نفدت الكمية', from: 'ابتداءً من {price}', buyNow: 'اشترِ الآن', quantity: 'الكمية', variants: 'الخيارات', chooseVariant: 'اختر خياراً',
    added: 'تمت الإضافة إلى السلة', description: 'الوصف', related: 'قد يعجبك أيضاً', gallery: 'صور المنتج', image: 'صورة {n} من {total}', inStock: 'متوفر',
    lowStock: 'بقيت كمية قليلة', reviews: 'التقييمات', noReviews: 'لا توجد تقييمات بعد', reviewsCount: '{count} تقييم', sortNewest: 'الأحدث', sortHighest: 'الأعلى تقييماً', sortLowest: 'الأقل تقييماً',
    allRatings: 'كل التقييمات', stars: '{n} نجوم', loadMore: 'المزيد من التقييمات', save: 'أضف إلى المفضلة', unsave: 'أزل من المفضلة', saved: 'تمت الإضافة إلى المفضلة', unsaved: 'تمت الإزالة من المفضلة',
    unavailable: 'غير متوفر', maxQuantity: 'يمكنك إضافة حتى {max} من هذا المنتج', sale: 'تخفيض', rating: 'التقييم {average} من 5', writeReview: 'اكتب تقييماً', editReview: 'عدّل تقييمك',
    yourRating: 'تقييمك', yourComment: 'تعليقك', submitReview: 'احفظ التقييم', reviewSaved: 'شكراً، تم حفظ تقييمك', verified: 'عملية شراء موثقة', perkDelivery: 'توصيل سريع', perkCod: 'الدفع عند الاستلام', perkQuality: 'مختارة بعناية', delivery: 'التوصيل والدفع',
    deliveryText: 'نوصل إلى باب بيتك. ادفع نقداً عند وصول طلبك.', detailsTitle: 'تفاصيل المنتج', detailSku: 'رمز المنتج', detailSize: 'المقاس', detailColor: 'اللون', returnsTitle: 'الإرجاع والعناية', returnsText: 'يمكن إرجاع المنتجات غير المفتوحة خلال المدة المذكورة في سياسة الإرجاع. اطّلع على الملصق لتعليمات العناية والتخزين.', quickAdd: 'إضافة سريعة',
  },
  catalog: {
    title: 'كل المنتجات', category: 'الفئة', results: '{count} منتج', sort: 'ترتيب حسب', sortNewest: 'الأحدث', sortPriceAsc: 'السعر: من الأقل إلى الأعلى', sortPriceDesc: 'السعر: من الأعلى إلى الأقل',
    availability: 'التوفر', all: 'الكل', inStockOnly: 'متوفر', outOfStock: 'نفدت الكمية', price: 'السعر', minPrice: 'من', maxPrice: 'إلى', apply: 'تطبيق', clear: 'مسح الفلاتر',
    filters: 'الفلاتر', emptyTitle: 'لا توجد منتجات مطابقة', emptyText: 'جرّب تغيير الفلاتر أو مسحها.', pagination: 'الصفحات', previous: 'السابق', next: 'التالي', page: 'صفحة {page} من {total}',
    categories: 'الفئات', breadcrumb: 'مسار التنقل', notFoundCategory: 'الفئة غير موجودة',
  },
  search: {
    title: 'البحث', placeholder: 'ابحث عن منتجات', label: 'ابحث في المتجر', submit: 'بحث', clear: 'مسح', suggestions: 'اقتراحات', popular: 'عمليات بحث شائعة', recent: 'عمليات بحث سابقة',
    removeRecent: 'إزالة {term}', clearRecent: 'مسح الكل', resultsFor: 'نتائج "{q}"', noResults: 'لا نتائج لـ "{q}"', tryPopular: 'جرّب أحد هذه الخيارات', tooShort: 'اكتب {min} أحرف على الأقل',
    unavailable: 'البحث غير متاح مؤقتاً', unavailableText: 'ما زال بإمكانك تصفح الكتالوج كاملاً.', browse: 'تصفح كل المنتجات', enterTerm: 'اكتب ما تبحث عنه', open: 'افتح البحث', close: 'أغلق البحث',
  },
  auth: {
    loginTitle: 'سجّل الدخول أو أنشئ حساباً', loginText: 'سنرسل لك رمزاً برسالة نصية. لا حاجة لكلمة مرور.', phone: 'رقم الجوال', phoneHint: 'مثال: 07 9123 4567', sendCode: 'أرسل الرمز',
    codeTitle: 'أدخل الرمز', codeText: 'أرسلنا رمزاً من {length} أرقام إلى {phone}.', code: 'رمز التحقق', verify: 'تحقق', resend: 'أعد إرسال الرمز', resendIn: 'إعادة الإرسال بعد {seconds} ث',
    changePhone: 'استخدم رقماً آخر', registerTitle: 'اقتربنا من النهاية', registerText: 'أخبرنا باسمك لإكمال إنشاء حسابك.', firstName: 'الاسم الأول', lastName: 'اسم العائلة', finish: 'أنشئ الحساب',
    welcome: 'أهلاً بعودتك', created: 'حسابك جاهز', logout: 'تسجيل الخروج', logoutAll: 'تسجيل الخروج من كل الأجهزة', signedOut: 'تم تسجيل الخروج', required: 'سجّل الدخول للمتابعة', restoring: 'نستعيد جلستك',
    invalidPhone: 'أدخل رقم جوال صحيحاً', invalidCode: 'أدخل الرمز المكون من {length} أرقام', nameRequired: 'أدخل اسمك', back: 'رجوع',
  },
  cart: {
    title: 'سلتك', empty: 'سلتك فارغة', emptyText: 'أضف ما سيحبه حيوانك الأليف.', continue: 'تابع التسوق', remove: 'إزالة', removed: 'تمت الإزالة من السلة', clear: 'إفراغ السلة',
    cleared: 'أصبحت سلتك فارغة', quantity: 'كمية {name}', increase: 'زيادة الكمية', decrease: 'إنقاص الكمية', subtotal: 'المجموع الفرعي', delivery: 'التوصيل', deliveryAtCheckout: 'يُحسب عند إتمام الطلب',
    total: 'الإجمالي', checkout: 'إتمام الطلب', summary: 'ملخص الطلب', issueOutOfStock: 'نفدت الكمية', issueLimited: 'المتاح {max} فقط', issueUnavailable: 'لم يعد متوفراً', fix: 'عالج العناصر المظللة للمتابعة',
    minOrder: 'الحد الأدنى للطلب {amount}', items: '{count} عناصر', itemsOne: 'عنصر واحد', updated: 'تم تحديث السلة', open: 'افتح السلة', drawerTitle: 'سلتك', viewCart: 'عرض السلة', drawerEmpty: 'لا شيء هنا بعد', justAdded: 'أُضيف للتو',
  },
  checkout: {
    title: 'إتمام الطلب', address: 'عنوان التوصيل', chooseAddress: 'اختر عنواناً', newAddress: 'أضف عنواناً جديداً', payment: 'الدفع', cod: 'الدفع عند الاستلام', codText: 'ادفع للسائق عند وصول طلبك.',
    notes: 'ملاحظات للسائق (اختياري)', place: 'أتمم الطلب', placing: 'نُرسل طلبك', total: 'المبلغ المطلوب', delivery: 'التوصيل إلى {area}', pickArea: 'اختر عنواناً لمعرفة رسوم التوصيل',
    totalChanged: 'تغيّر الإجمالي. راجع الإجمالي الجديد وأتمم الطلب مرة أخرى.', minOrder: 'الحد الأدنى للطلب {amount}', emptyCart: 'سلتك فارغة', noAddresses: 'أضف عنوان توصيل للمتابعة',
    buyNow: 'شراء مباشر', failed: 'تعذر إتمام طلبك. لم يُخصم أي مبلغ. حاول مرة أخرى.', placed: 'تم إرسال الطلب', summary: 'منتجاتك',
  },
  orders: {
    title: 'طلباتي', empty: 'لا توجد طلبات بعد', emptyText: 'عندما تُتمّ طلباً سيظهر هنا.', active: 'الحالية', closed: 'السابقة', number: 'الطلب {number}', placedOn: 'تاريخ الطلب {date}', items: '{count} عناصر',
    total: 'الإجمالي', view: 'عرض الطلب', cancel: 'إلغاء الطلب', cancelConfirm: 'إلغاء هذا الطلب؟', cancelText: 'لا يمكن التراجع عن ذلك.', keep: 'الإبقاء على الطلب', cancelled: 'تم إلغاء طلبك', cancelFailed: 'لم يعد بالإمكان إلغاء هذا الطلب',
    tracking: 'تتبع الطلب', delivery: 'عنوان التوصيل', payment: 'الدفع', subtotal: 'المجموع الفرعي', deliveryFee: 'التوصيل', thanks: 'شكراً لك! طلبك في طريقه إلى التجهيز.', back: 'العودة إلى الطلبات',
    status: {
      RECEIVED: 'تم استلام الطلب', CONFIRMED: 'تم التأكيد', PREPARING: 'قيد التجهيز', ON_THE_WAY: 'في الطريق', DELIVERED: 'تم التسليم', CANCELLED: 'ملغي', REJECTED: 'تعذر قبول الطلب',
      DELIVERY_FAILED: 'فشلت محاولة التوصيل', RETURNED: 'مرتجع', REFUNDED: 'تم الاسترداد',
    },
    notFound: 'الطلب غير موجود',
  },
  account: {
    title: 'حسابي', profile: 'الملف الشخصي', save: 'احفظ التغييرات', saved: 'تم الحفظ', phone: 'رقم الجوال', addresses: 'العناوين', addressesText: 'أين نوصّل؟', addAddress: 'أضف عنواناً', editAddress: 'عدّل العنوان',
    emptyAddresses: 'لا توجد عناوين محفوظة', emptyAddressesText: 'أضف عنواناً لإتمام الطلبات أسرع.', label: 'التسمية', city: 'المدينة', area: 'المنطقة', street: 'الشارع', building: 'المبنى', apartment: 'الشقة', recipient: 'اسم المستلم', notes: 'ملاحظات', makeDefault: 'اجعله الافتراضي', isDefault: 'افتراضي',
    delete: 'حذف', deleteConfirm: 'حذف هذا العنوان؟', deleted: 'تم حذف العنوان', addressSaved: 'تم حفظ العنوان', limit: 'يمكنك حفظ حتى {max} عناوين', quick: 'روابط سريعة', cancel: 'إلغاء', chooseCity: 'اختر مدينة', chooseArea: 'اختر منطقة',
    required: 'هذا الحقل مطلوب', loadingAreas: 'نحمّل المناطق',
  },
  wishlist: { title: 'المفضلة', empty: 'مفضلتك فارغة', emptyText: 'اضغط على القلب في أي منتج لحفظه لوقت لاحق.', remove: 'إزالة', removed: 'تمت الإزالة من المفضلة' },
  notifications: {
    title: 'الإشعارات', empty: 'لا توجد إشعارات', emptyText: 'ستظهر هنا تحديثات الطلبات والعروض.', markAll: 'تعليم الكل كمقروء', unread: '{count} غير مقروء', markRead: 'تعليم كمقروء', allRead: 'لا جديد',
  },
  reviews: { title: 'تقييماتي', empty: 'لا توجد تقييمات بعد', emptyText: 'قيّم المنتجات التي اشتريتها لمساعدة غيرك من محبي الحيوانات.', edit: 'تعديل', forProduct: 'تقييم {name}', unavailable: 'هذا المنتج لم يعد متاحاً' },
  chrome: { announcement: 'الدفع عند الاستلام، يصلك حتى الباب', brandHome: '{name}: الرئيسية', close: 'إغلاق', },
  pages: { title: 'معلومات', notFound: 'الصفحة غير موجودة', footer: 'معلومات', unsafeLink: 'تمت إزالة الرابط' },
  footer: { rights: 'جميع الحقوق محفوظة', shop: 'المتجر', help: 'مساعدة', tagline: 'كل ما تحتاجه لحيواناتك الأليفة.' },
  states: {
    notFoundTitle: 'لم نجد هذه الصفحة', notFoundText: 'ربما نُقلت أو لم تكن موجودة.', home: 'العودة إلى الرئيسية', offline: 'أنت غير متصل', offlineText: 'تحقق من اتصالك. سنعيد الاتصال تلقائياً.',
    back: 'عدت متصلاً', maintenanceTitle: 'سنعود بعد قليل', maintenanceText: 'يجري تحديث المتجر. حاول مجدداً بعد دقائق.', errorTitle: 'حدث خطأ ما', errorText: 'حاول مرة أخرى.',
    newVersion: 'يتوفر إصدار جديد من المتجر', reload: 'إعادة التحميل', dismiss: 'تجاهل', loginFailed: 'تعذر التحقق منك', rateLimited: 'محاولات كثيرة. انتظر قليلاً.', network: 'تعذر الوصول إلى الخادم. تحقق من اتصالك.',
    sessionExpired: 'انتهت جلستك. سجّل الدخول مجدداً.', close: 'إغلاق',
  },
  errors: {
    OTP_INVALID: 'الرمز غير صحيح', OTP_EXPIRED: 'انتهت صلاحية الرمز. اطلب رمزاً جديداً.', OTP_HOURLY_LIMIT_REACHED: 'طلبت رموزاً كثيرة. حاول لاحقاً.',
    OTP_RESEND_TOO_SOON: 'انتظر قبل طلب رمز جديد', OTP_BLOCKED: 'رموز خاطئة كثيرة. حاول بعد 15 دقيقة.', OTP_DELIVERY_FAILED: 'تعذر إرسال الرمز. حاول بعد قليل.',
    VALIDATION_FAILED: 'تحقق من الحقول المظللة', CART_EMPTY: 'سلتك فارغة', ORDER_MIN_VALUE_NOT_MET: 'سلتك أقل من الحد الأدنى للطلب',
    ORDER_TOTAL_CHANGED: 'تغيّر الإجمالي. راجعه وحاول مجدداً.', ORDER_CANNOT_CANCEL: 'لم يعد بالإمكان إلغاء هذا الطلب', ORDER_STATE_CHANGED: 'تم تحديث الطلب للتو. حمّلنا أحدث حالة.',
    CART_QUANTITY_LIMIT: 'الكمية أكبر مما يمكنك إضافته من هذا المنتج', LOCATION_INVALID: 'هذه المنطقة غير متاحة', ADDRESS_LIMIT_REACHED: 'وصلت إلى حد العناوين',
    SEARCH_UNAVAILABLE: 'البحث غير متاح مؤقتاً', UNKNOWN: 'حدث خطأ ما. حاول مرة أخرى.',
  },
};
