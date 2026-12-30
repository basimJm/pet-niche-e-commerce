import type { AdminComponents } from '@niche/api-client';
import type { MockScenario } from '@niche/api-client/mocks';

type S = AdminComponents['schemas'];
export type OrderStatus = S['AdminOrder']['status'];
export type Media = S['AdminMedia'];

/** Mock data lives only in this folder; it is imported only when APP_ENV is `mock`. */
const NOW = Date.parse('2026-12-27T12:00:00.000Z');
export const iso = (daysAgo: number, hours = 0) => new Date(NOW - daysAgo * 86_400_000 - hours * 3_600_000).toISOString();
const text = (ar: string, en: string) => ({ ar, en });

const svg = (hue: number, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="hsl(${hue} 55% 82%)"/><circle cx="200" cy="180" r="95" fill="hsl(${hue} 50% 62%)"/><text x="200" y="340" text-anchor="middle" font-size="28" fill="#2d1d14">${label}</text></svg>`,
  )}`;

const PHOTOS = ['dog-collar-leash', 'dog-treats', 'dog-plush-toy', 'dog-collar', 'dog-food-bowl', 'dog-leashes', 'dog-accessories', 'dog-food-kibble', 'cat-toys', 'cat-feather-toy', 'cat-food-bowls', 'cat-bowl'];
/** Stable photo per media id (files in public/mock/photos, licences in LICENSES.md); fresh uploads keep a generated placeholder. */
const photo = (id: string) => `/mock/photos/${PHOTOS[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % PHOTOS.length]}.webp`;

export const imageMedia = (id: string, hue: number, label: string, attached = true): S['ImageMedia'] & { attached: boolean; createdAt: string } => {
  const url = label === 'Upload' ? svg(hue, label) : photo(id);
  return { id, kind: 'image', width: 400, height: 400, urls: { thumb: url, medium: url, large: url }, attached, createdAt: iso(20) };
};

export const ADMIN = { id: 'admin-1', email: 'owner@example.test', name: 'Owner', role: 'owner' } as const;
export const MOCK_PASSWORD = 'mock-password';

const PRODUCTS: [string, string, string, number, number, number][] = [
  ['dog-food', 'علف كلاب بالدجاج', 'Chicken dog food', 18500, 11000, 20],
  ['cat-tree', 'شجرة تسلّق للقطط', 'Cat climbing tree', 42000, 26000, 200],
  ['leash', 'رباط كلب مريح', 'Comfort dog leash', 6500, 3000, 18],
  ['bird-cage', 'قفص طيور واسع', 'Spacious bird cage', 31000, 19000, 90],
  ['fish-tank', 'حوض أسماك صغير', 'Small fish tank', 27500, 16000, 160],
  ['cat-toy', 'لعبة قطط تفاعلية', 'Interactive cat toy', 4500, 2000, 300],
];

const STATUS_FLOW: OrderStatus[] = [
  'NEW', 'NEW', 'CONFIRMED', 'SUPPLIER_ASSIGNED', 'SUPPLIER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERY_ASSIGNED',
  'SHIPPED', 'ON_DELIVERY', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNED', 'REFUNDED', 'CANCELLED', 'REJECTED',
];

const SUPPLIER_STEP: Partial<Record<OrderStatus, NonNullable<S['AdminOrderSupplier']['status']>>> = {
  SUPPLIER_ASSIGNED: 'ASSIGNED', SUPPLIER_ACCEPTED: 'ACCEPTED', PREPARING: 'PREPARING', READY_FOR_PICKUP: 'READY',
};
const AFTER_READY: OrderStatus[] = ['DELIVERY_ASSIGNED', 'SHIPPED', 'ON_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNED', 'REFUNDED'];
const CUSTOMER_STATUS: Record<string, string> = {
  NEW: 'PENDING', CONFIRMED: 'CONFIRMED', DELIVERED: 'DELIVERED', CANCELLED: 'CANCELLED', REJECTED: 'REJECTED', RETURNED: 'RETURNED', REFUNDED: 'REFUNDED',
  SUPPLIER_ASSIGNED: 'CONFIRMED', SUPPLIER_ACCEPTED: 'CONFIRMED', PREPARING: 'PREPARING', READY_FOR_PICKUP: 'PREPARING',
  DELIVERY_ASSIGNED: 'IN_DELIVERY', SHIPPED: 'IN_DELIVERY', ON_DELIVERY: 'IN_DELIVERY', DELIVERY_FAILED: 'DELIVERY_FAILED',
};
export const customerStatusOf = (status: OrderStatus) => CUSTOMER_STATUS[status] as string;

export interface Store {
  customers: S['AdminCustomer'][];
  addresses: S['AdminCustomerAddress'][];
  cities: S['AdminCity'][];
  areas: S['AdminArea'][];
  categories: S['AdminCategory'][];
  products: S['AdminProduct'][];
  media: Media[];
  suppliers: S['AdminSupplier'][];
  companies: S['AdminDeliveryCompany'][];
  orders: S['AdminOrder'][];
  reviews: S['AdminReview'][];
  broadcasts: S['AdminNotificationBroadcast'][];
  banners: S['AdminBanner'][];
  pages: S['AdminPage'][];
  settings: S['AdminSetting'][];
  outbox: S['AdminOutboxFailedEvent'][];
  /** Settled supplier payments keyed `orderId:supplierId`, and delivery settlements keyed `orderId:attemptId`. */
  supplierPaid: Map<string, { amount: number; at: string; reference?: string }>;
  deliveryReceived: Map<string, { amount: number; at: string; netGroupId: string | null }>;
  search: { engine: 'up' | 'down'; indexed: number; lastReconcile: S['AdminSearchReconcileResult'] | null };
  sequence: number;
}

const PAGE_SLUGS = ['contact', 'about', 'faq', 'shipping-policy', 'return-policy', 'privacy', 'terms'] as const;

const CUSTOMER_NAMES = ['Omar Haddad', 'Lina Saleh', 'Yousef Nasser', 'Rana Khoury', 'Sami Aziz', 'Dana Qasem'];

function buildOrder(index: number, status: OrderStatus, store: Pick<Store, 'products' | 'companies'>): S['AdminOrder'] {
  const created = iso(18 - index, index);
  const items: S['AdminOrderItem'][] = [0, 1].map((slot) => {
    const product = store.products[(index + slot) % store.products.length] as S['AdminProduct'];
    const variant = product.variants[0] as S['AdminProduct']['variants'][number];
    return {
      id: `item-${index}-${slot}`, productId: product.id, variantId: variant.id, name: product.name,
      variantLabel: { sku: variant.sku, size: variant.size }, imageId: product.mediaIds[0] as string, image: product.images[0] as S['ImageMedia'],
      quantity: slot + 1, originalPrice: product.price, salePrice: product.salePrice, fulfillProductId: product.id,
      fulfillVariantId: variant.id, supplierId: product.supplierId as string, supplierCost: product.supplierCost,
      stockHeld: !['CANCELLED', 'REJECTED'].includes(status), stockReserved: !['CANCELLED', 'REJECTED'].includes(status), switches: [],
    };
  });
  const subtotal = items.reduce((sum, item) => sum + item.salePrice * item.quantity, 0);
  const gross = items.reduce((sum, item) => sum + item.originalPrice * item.quantity, 0);
  const deliveryFee = 2000;
  const supplierIds = [...new Set(items.map((item) => item.supplierId))];
  const supplierStatus = SUPPLIER_STEP[status] ?? (AFTER_READY.includes(status) ? 'READY' : null);
  const reachedDelivery = AFTER_READY.includes(status);
  const company = store.companies[0] as S['AdminDeliveryCompany'];
  const early = status === 'SHIPPED' || status === 'DELIVERY_ASSIGNED';
  const attempts: S['AdminOrderDeliveryAttempt'][] = reachedDelivery
    ? [{
        id: `attempt-${index}`, number: 1, companyId: company.id, cost: 1500, trackingNumber: `TRK-${1000 + index}`,
        personName: early ? null : 'Khaled', personPhone: early ? null : '+962790000001',
        outcome: status === 'DELIVERY_FAILED' ? 'FAILED' : ['DELIVERED', 'RETURNED', 'REFUNDED'].includes(status) ? 'DELIVERED' : 'PENDING',
        createdAt: iso(10 - (index % 5)), endedAt: ['DELIVERY_ASSIGNED', 'SHIPPED', 'ON_DELIVERY'].includes(status) ? null : iso(8 - (index % 5)), voided: false,
      }]
    : [];
  const delivered = ['DELIVERED', 'RETURNED', 'REFUNDED'].includes(status);
  const refunds: S['AdminOrderRefund'][] = status === 'REFUNDED' ? [{ id: `refund-${index}`, amount: subtotal, supplierRefund: 0, note: null, at: iso(3), adminId: ADMIN.id, voided: false }] : [];
  const timeline: S['AdminOrderTimelineEntry'][] = [
    { id: `t-${index}-0`, at: created, actor: { type: 'customer', id: `customer-${(index % 6) + 1}` }, kind: 'CREATED', from: null, to: 'NEW', customerStatus: 'PENDING' },
  ];
  if (status !== 'NEW') {
    timeline.push({ id: `t-${index}-1`, at: iso(17 - index, 2), actor: { type: 'admin', id: ADMIN.id }, kind: 'STATUS', from: 'NEW', to: status, customerStatus: customerStatusOf(status), reason: null });
  }
  return {
    id: `order-${index + 1}`, orderNumber: `ORD-${2601 + index}`, customerId: `customer-${(index % 6) + 1}`, customerName: CUSTOMER_NAMES[index % 6] as string, customerPhone: `+9627912345${60 + (index % 6)}`, status, customerStatus: customerStatusOf(status),
    deliveryAreaName: text('الجبيهة', 'Jubeiha'), deliveryCityName: text('عمّان', 'Amman'),
    preparationStarted: ['PREPARING', 'READY_FOR_PICKUP', ...AFTER_READY].includes(status), version: 1, total: subtotal + deliveryFee, deliveryFee,
    returnKind: status === 'RETURNED' || status === 'REFUNDED' ? 'AFTER_DELIVERY' : null,
    suppliers: supplierIds.map((supplierId) => ({ supplierId, status: supplierStatus })), createdAt: created, updatedAt: iso(17 - index, 2), source: 'cart', items,
    address: {
      recipientName: 'Omar Haddad', phone: '+962791234567', countryCode: 'JO', cityId: 'city-1', areaId: 'area-1', cityName: text('عمّان', 'Amman'),
      areaName: text('الجبيهة', 'Jubeiha'), street: 'Street 12', building: '5', apartment: '3', deliveryNotes: 'Call on arrival',
    },
    grossAmount: gross, discountAmount: gross - subtotal, subtotal, notes: '', deliveryAttempts: attempts, deliveryCostTotal: attempts.reduce((sum, a) => sum + a.cost, 0),
    refunds, refundedAmount: refunds.reduce((sum, r) => sum + r.amount, 0), refundedReturnUsed: false, deliveredAt: delivered ? iso(8 - (index % 5)) : null, timeline,
  };
}

/** A fresh in-memory data set. The `empty` scenario has no records, only what the panel needs to run (pages, settings). */
export function createStore(scenario: MockScenario = 'ok'): Store {
  const empty = scenario === 'empty';
  const some = <T>(items: T[]): T[] => (empty ? [] : items);

  const suppliers: S['AdminSupplier'][] = some(['Petmart Wholesale', 'Green Paws', 'Aqua World'].map((name, index) => ({
    id: `supplier-${index + 1}`, name, company: `${name} Co.`, contactPerson: `Contact ${index + 1}`, phone: `+96279000010${index}`, whatsapp: `+96279000010${index}`,
    email: `sales${index + 1}@example.test`, address: 'Amman, Jordan', isActive: index !== 2, notes: '', createdAt: iso(60 - index),
  })));
  const media: Media[] = some(PRODUCTS.map(([, , en, , , hue], index) => imageMedia(`media-${index + 1}`, hue, en)));
  media.push(...some([imageMedia('media-spare-1', 150, 'Unused', false)]));
  const categories: S['AdminCategory'][] = some([['dogs', 'كلاب', 'Dogs', 'Everything for dogs'], ['cats', 'قطط', 'Cats', 'Everything for cats'], ['birds', 'طيور', 'Birds', 'Bird supplies']].map(([slug, ar, en, description], index) => ({
    id: `category-${index + 1}`, slug: slug as string, name: text(ar as string, en as string), description: text(`${ar} - وصف`, description as string),
    imageId: `media-${index + 1}`, image: media[index] as S['ImageMedia'], sortOrder: index + 1, isActive: true, createdAt: iso(50), updatedAt: iso(30),
  })));
  const products: S['AdminProduct'][] = some(PRODUCTS.map(([slug, ar, en, price, cost, hue], index) => {
    const discounted = index % 3 === 0;
    const image = imageMedia(`media-${index + 1}`, hue, en);
    const quantity = index === 5 ? 0 : 8 + index;
    return {
      id: `product-${index + 1}`, slug, name: text(ar, en), description: text(`${ar} - وصف مفصل`, `${en} - a detailed description`), categoryId: `category-${(index % 3) + 1}`,
      supplierId: `supplier-${(index % 2) + 1}`, status: index === 4 ? 'draft' : index === 5 ? 'out_of_stock' : 'active', price, supplierCost: cost,
      discount: discounted ? { type: 'percentage', value: 15, startsAt: null, endsAt: null } : null, discountActive: discounted,
      salePrice: discounted ? Math.round(price * 0.85) : price, isRecommended: index === 0,
      seo: { title: text(ar, en), description: text(`${ar} وصف`, `${en} description`), keywords: { ar: [ar], en: [en] } },
      mediaIds: [image.id], images: [image], video: null, totalQuantity: quantity,
      variants: [{ id: `variant-${index + 1}-1`, sku: `SKU-${index + 1}`, color: index % 2 === 1 ? { name: text('بني', 'Brown'), hex: '#8b5a2b' } : null, size: 'M', quantity, available: quantity, reserved: 0, imageIds: [] }],
      createdAt: iso(40 - index), updatedAt: iso(5),
    };
  }));
  const companies: S['AdminDeliveryCompany'][] = some(['FastGo Delivery', 'Jordan Express'].map((name, index) => ({
    id: `company-${index + 1}`, name, contactPerson: `Dispatcher ${index + 1}`, phone: `+96279000020${index}`, email: `ops${index + 1}@example.test`, isActive: true, notes: '',
    zoneCosts: [{ areaId: 'area-1', cost: 1500 }], createdAt: iso(45),
  })));
  const orders = empty ? [] : STATUS_FLOW.map((status, index) => buildOrder(index, status, { products, companies }));
  const customers: S['AdminCustomer'][] = some(CUSTOMER_NAMES.map((full, index) => {
    const [firstName, lastName] = full.split(' ') as [string, string];
    return {
      id: `customer-${index + 1}`, phone: `+9627912345${60 + index}`, firstName, lastName, status: index === 4 ? 'blocked' : 'active', blockedAt: index === 4 ? iso(4) : null,
      blockReason: index === 4 ? 'Repeated fake orders' : null, notes: index === 0 ? 'Prefers evening delivery' : '', tags: index === 0 ? ['vip'] : [], lastLoginAt: iso(index), createdAt: iso(90 - index),
    } as S['AdminCustomer'];
  }));
  const addresses: S['AdminCustomerAddress'][] = customers.map((customer, index) => ({
    id: `address-${index + 1}`, label: 'Home', recipientName: `${customer.firstName} ${customer.lastName}`, phone: customer.phone, countryCode: 'JO', cityId: 'city-1', areaId: 'area-1',
    street: `Street ${index + 10}`, building: '5', apartment: null, deliveryNotes: null, isDefault: true, createdAt: iso(80),
  }));
  const cities: S['AdminCity'][] = some([['عمّان', 'Amman'], ['إربد', 'Irbid'], ['العقبة', 'Aqaba']].map(([ar, en], index) => ({
    id: `city-${index + 1}`, name: text(ar as string, en as string), sortOrder: index + 1, isActive: true, createdAt: iso(100),
  })));
  const areas: S['AdminArea'][] = some([['الجبيهة', 'Jubeiha', 1, 2000], ['عبدون', 'Abdoun', 1, 2500], ['الحصن', 'Hosn', 2, 3000], ['الشاطئ', 'Beach', 3, 3500]].map(([ar, en, cityIndex, fee], index) => ({
    id: `area-${index + 1}`, cityId: `city-${cityIndex}`, name: text(ar as string, en as string), deliveryFee: fee as number, isActive: index !== 3, createdAt: iso(100),
  })));
  const reviews: S['AdminReview'][] = (empty ? [] : [5, 4, 2, 5, 1, 3]).map((rating, index) => ({
    id: `review-${index + 1}`, productId: `product-${(index % 4) + 1}`, productName: (products[index % 4] as S['AdminProduct']).name, productSlug: (products[index % 4] as S['AdminProduct']).slug, customerId: `customer-${index + 1}`, authorName: (customers[index] as S['AdminCustomer']).firstName, rating,
    comment: ['Excellent quality', 'Good value', 'Arrived late', 'My cat loves it', 'Broke after a week', 'Average'][index] as string, verifiedBuyer: index % 2 === 0,
    hidden: index === 4, hiddenReason: index === 4 ? 'Abusive language' : null, hiddenAt: index === 4 ? iso(2) : null, createdAt: iso(12 - index), editedAt: null,
  }));
  const broadcasts: S['AdminNotificationBroadcast'][] = some([
    { id: 'broadcast-1', title: text('عرض نهاية العام', 'Year-end offer'), body: text('خصم 20٪ على كل الأعلاف', '20% off all food'), data: {}, status: 'sent', delivered: 128, createdAt: iso(6), completedAt: iso(6) },
    { id: 'broadcast-2', title: text('منتجات جديدة', 'New arrivals'), body: text('وصلت منتجات جديدة', 'New products arrived'), data: { screen: 'new' }, status: 'sending', delivered: 40, createdAt: iso(1), completedAt: null },
  ] as S['AdminNotificationBroadcast'][]);
  const banners: S['AdminBanner'][] = some([0, 1].map((index) => ({
    id: `banner-${index + 1}`, title: text(['خصم على الأعلاف', 'ألعاب جديدة'][index] as string, ['Savings on food', 'New toys'][index] as string), subtitle: index === 0 ? text('لفترة محدودة', 'Limited time') : null,
    imageId: `media-${index + 1}`, image: media[index] as S['ImageMedia'], ctaLabel: index === 0 ? text('تسوّق الآن', 'Shop now') : null, ctaLink: index === 0 ? '/products' : null,
    sortOrder: index + 1, isActive: index === 0, createdAt: iso(30), updatedAt: iso(10),
  })));
  const pages: S['AdminPage'][] = PAGE_SLUGS.map((slug, index) => {
    const written = index < 3 && !empty;
    return {
      slug, title: written ? text(slug, slug) : text('', ''), content: written ? text(`# ${slug}\n\nمرحبا **بكم**`, `# ${slug}\n\nWelcome **friends**`) : text('', ''),
      isPublished: index < 2 && !empty, exists: written, updatedAt: written ? iso(9) : null,
    };
  });
  const settings: S['AdminSetting'][] = [
    { key: 'search.popularWindowDays', value: 30, default: 30, min: 1, max: 365, description: 'Days used to rank popular searches', updatedAt: null },
    { key: 'catalog.bestSellersWindowDays', value: 30, default: 30, min: 1, max: 365, description: 'Days used to compute best sellers', updatedAt: iso(7) },
    { key: 'cart.maxItemQuantity', value: 10, default: 10, min: 1, max: 1000, description: 'Maximum quantity of one item in a cart', updatedAt: null },
    { key: 'order.minOrderValue', value: 5000, default: 5000, min: 0, max: 1_000_000_000, description: 'Minimum order subtotal in fils', updatedAt: null },
  ];
  const outbox: S['AdminOutboxFailedEvent'][] = some([1, 2].map((n) => ({
    id: `event-${n}`, type: n === 1 ? 'product.updated' : 'order.created', aggregateId: `agg-${n}`, attempts: 5, lastError: n === 1 ? 'Search engine unreachable' : null, failedAt: iso(0, n), createdAt: iso(0, n + 3),
  })));

  return {
    customers, addresses: some(addresses), cities, areas, categories, products, media, suppliers, companies, orders, reviews, broadcasts, banners, pages, settings, outbox,
    supplierPaid: new Map(), deliveryReceived: new Map(), search: { engine: 'up', indexed: products.filter((p) => p.status === 'active').length, lastReconcile: null }, sequence: 100,
  };
}
