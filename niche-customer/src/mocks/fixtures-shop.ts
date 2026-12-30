import type { CustomerComponents } from '@niche/api-client';
import { products } from './fixtures';

type S = CustomerComponents['schemas'];

export const MOCK_PHONE = '+962791234567';
export const MOCK_OTP = '123456';
export const MIN_ORDER_VALUE = 5000;
export const MAX_ITEM_QUANTITY = 5;
export const ADDRESS_LIMIT = 5;

export const cities: S['CustomerCity'][] = [
  { id: 'mock-city-1', name: { ar: 'عمّان', en: 'Amman' } },
  { id: 'mock-city-2', name: { ar: 'إربد', en: 'Irbid' } },
];

export const areas: S['CustomerArea'][] = [
  { id: 'mock-area-1', cityId: 'mock-city-1', name: { ar: 'عبدون', en: 'Abdoun' }, deliveryFee: 2000 },
  { id: 'mock-area-2', cityId: 'mock-city-1', name: { ar: 'الجبيهة', en: 'Jubeiha' }, deliveryFee: 2500 },
  { id: 'mock-area-3', cityId: 'mock-city-2', name: { ar: 'وسط إربد', en: 'Irbid center' }, deliveryFee: 3000 },
];

export const pageList = ['about', 'contact', 'faq', 'shipping-policy', 'return-policy', 'privacy', 'terms'] as const;

const titles: Record<(typeof pageList)[number], [string, string]> = {
  about: ['من نحن', 'About us'],
  contact: ['اتصل بنا', 'Contact'],
  faq: ['الأسئلة الشائعة', 'FAQ'],
  'shipping-policy': ['سياسة الشحن', 'Shipping policy'],
  'return-policy': ['سياسة الإرجاع', 'Return policy'],
  privacy: ['الخصوصية', 'Privacy'],
  terms: ['الشروط والأحكام', 'Terms'],
};

/** The terms page carries hostile Markdown on purpose: the renderer must show it as inert text. */
const hostile = '\n\n<script>window.__pwned = true</script>\n\n<img src=x onerror="window.__pwned = true">\n\n[Click me](javascript:window.__pwned=true)';

export const pages = (slug: string): S['CustomerPage'] | null => {
  const title = titles[slug as keyof typeof titles];
  if (!title) return null;
  const body = (lang: 'ar' | 'en') =>
    `# ${title[lang === 'ar' ? 0 : 1]}\n\n${lang === 'ar' ? 'نحن نهتم بحيوانك الأليف. اكتب لنا في أي وقت.' : 'We care about your pet. Write to us any time.'}\n\n- **${lang === 'ar' ? 'سريع' : 'Fast'}**\n- *${lang === 'ar' ? 'موثوق' : 'Reliable'}*\n\n[${lang === 'ar' ? 'المتجر' : 'Shop'}](/products)${slug === 'terms' ? hostile : ''}`;
  return { slug, title: { ar: title[0], en: title[1] }, content: { ar: body('ar'), en: body('en') }, updatedAt: '2026-01-01T00:00:00.000Z' };
};

export const pageLinks = (): S['CustomerPageLink'][] =>
  pageList.map((slug) => ({ slug, title: { ar: titles[slug][0], en: titles[slug][1] } }));

export const popularSearches = ['dog food', 'cat toy', 'leash'];

const authors = ['Omar H.', 'Lina K.', 'Sami A.', 'Rana M.', 'Yousef T.', 'Dana S.', 'Hadi R.'];
export const seedReviews = (productId: string): S['CustomerReview'][] =>
  productId === 'mock-product-1'
    ? authors.map((authorName, index) => ({
        id: `mock-review-${index + 1}`,
        authorName,
        rating: 5 - (index % 3),
        comment: index % 2 === 0 ? 'My dog loves it. Great quality and fast delivery.' : '',
        verifiedBuyer: index % 2 === 0,
        createdAt: `2026-0${(index % 9) + 1}-10T10:00:00.000Z`,
        editedAt: null,
      }))
    : [];

export const seedNotifications = (): S['CustomerNotification'][] => [
  { id: 'mock-notification-1', type: 'order.status', title: { ar: 'طلبك في الطريق', en: 'Your order is on the way' }, body: { ar: 'الطلب ORD-000002 في الطريق إليك.', en: 'Order ORD-000002 is on its way.' }, data: { orderNumber: 'ORD-000002' }, read: false, createdAt: '2026-12-20T10:00:00.000Z' },
  { id: 'mock-notification-2', type: 'order.rate', title: { ar: 'قيّم مشترياتك', en: 'Rate your purchase' }, body: { ar: 'كيف كانت تجربتك؟', en: 'How was it?' }, data: { orderNumber: 'ORD-000001', productId: 'mock-product-1' }, read: false, createdAt: '2026-12-10T10:00:00.000Z' },
  { id: 'mock-notification-3', type: 'offer', title: { ar: 'عرض الشتاء', en: 'Winter offer' }, body: { ar: 'خصم على المعاطف.', en: 'Discount on coats.' }, data: {}, read: true, createdAt: '2026-12-01T10:00:00.000Z' },
];

export const seedAddresses = (): S['CustomerAddress'][] => [
  { id: 'mock-address-1', label: 'Home', recipientName: 'Omar Haddad', phone: MOCK_PHONE, countryCode: 'JO', cityId: 'mock-city-1', areaId: 'mock-area-1', street: 'Wasfi Al-Tal St.', building: '12', apartment: '4', deliveryNotes: null, isDefault: true, createdAt: '2026-01-01T10:00:00.000Z' },
];

type OrderInput = { id: string; number: string; status: string; createdAt: string; canCancel: boolean; lines: { slug: string; quantity: number }[]; timeline: string[] };

export function buildOrder(input: OrderInput, address: S['CustomerAddress'], fee: number): S['CustomerOrder'] {
  const items = input.lines.map((line, index) => {
    const card = products.find((p) => p.slug === line.slug) as S['CustomerProductCard'];
    return { id: `${input.id}-item-${index}`, productId: card.id, variantId: `${card.id}-v1`, name: card.name, variant: { color: { ar: 'بني', en: 'Brown' }, size: 'M' }, image: card.image, quantity: line.quantity, unitPrice: card.price, salePrice: card.salePrice, lineTotal: card.salePrice * line.quantity };
  });
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const full = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const city = cities.find((c) => c.id === address.cityId) as S['CustomerCity'];
  const area = areas.find((a) => a.id === address.areaId) as S['CustomerArea'];
  return {
    id: input.id,
    orderNumber: input.number,
    status: input.status,
    createdAt: input.createdAt,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    total: subtotal + fee,
    canCancel: input.canCancel,
    items,
    address: { recipientName: address.recipientName, phone: address.phone, countryCode: 'JO', cityId: address.cityId, areaId: address.areaId, cityName: city.name, areaName: area.name, street: address.street, building: address.building, apartment: address.apartment, deliveryNotes: address.deliveryNotes },
    subtotal,
    discountAmount: full - subtotal,
    deliveryFee: fee,
    refundedAmount: 0,
    trackingNumber: input.status === 'ON_THE_WAY' ? 'TRK-4471' : null,
    deliveryPerson: input.status === 'ON_THE_WAY' ? { name: 'Khaled', phone: '+962790000000' } : null,
    timeline: input.timeline.map((status, index) => ({ status, at: `2026-12-${10 + index}T10:00:00.000Z` })),
  };
}

export const seedOrders = (): S['CustomerOrder'][] => {
  const address = seedAddresses()[0] as S['CustomerAddress'];
  return [
    buildOrder({ id: 'mock-order-3', number: 'ORD-000003', status: 'RECEIVED', createdAt: '2026-12-22T10:00:00.000Z', canCancel: true, lines: [{ slug: 'leash', quantity: 1 }], timeline: ['RECEIVED'] }, address, 2000),
    buildOrder({ id: 'mock-order-2', number: 'ORD-000002', status: 'ON_THE_WAY', createdAt: '2026-12-18T10:00:00.000Z', canCancel: false, lines: [{ slug: 'bed', quantity: 1 }, { slug: 'dog-bowl', quantity: 2 }], timeline: ['RECEIVED', 'CONFIRMED', 'PREPARING', 'ON_THE_WAY'] }, address, 2000),
    buildOrder({ id: 'mock-order-1', number: 'ORD-000001', status: 'DELIVERED', createdAt: '2026-12-05T10:00:00.000Z', canCancel: false, lines: [{ slug: 'dog-food', quantity: 2 }], timeline: ['RECEIVED', 'CONFIRMED', 'PREPARING', 'ON_THE_WAY', 'DELIVERED'] }, address, 2000),
    buildOrder({ id: 'mock-order-0', number: 'ORD-000000', status: 'CANCELLED', createdAt: '2026-11-20T10:00:00.000Z', canCancel: false, lines: [{ slug: 'cat-toy', quantity: 1 }], timeline: ['RECEIVED', 'CANCELLED'] }, address, 2000),
  ];
};
