import type { CustomerComponents as components } from '@niche/api-client';

type S = components['schemas'];

/** Mock data lives only in this folder; it is imported only when APP_ENV is `mock`. */

const PHOTOS = '/mock/photos';

/** Local sample photo in three sizes. `second` is the hover photo (API gap: the card has no second image, see STATUS "Shared requests"). */
export const photo = (id: string, name: string, second?: string): S['ImageMedia'] => ({
  id,
  kind: 'image',
  width: 1200,
  height: 1500,
  urls: {
    thumb: `${PHOTOS}/${name}@480.webp`,
    medium: `${PHOTOS}/${name}@900.webp`,
    large: `${PHOTOS}/${name}.webp`,
    ...(second ? { hover: `${PHOTOS}/${second}@900.webp` } : {}),
  },
});

/** slug, Arabic name, English name, price in fils, category index (1-8), photo base name (suffix -1 and -2 are the two views) */
const names: [string, string, string, number, number, string][] = [
  ['dog-food', 'علف كلاب بالدجاج', 'Chicken dog food', 18500, 1, 'dog-food-kibble'],
  ['cat-tree', 'شجرة تسلّق للقطط', 'Cat climbing tree', 42000, 6, 'cat-tree'],
  ['leash', 'رباط كلب برتقالي', 'Comfort dog leash', 6500, 5, 'red-leash'],
  ['dog-food-raw', 'طعام كلاب طازج', 'Fresh dog food', 21000, 1, 'dog-food-raw'],
  ['cat-bowl', 'وعاء قطط سيراميك', 'Ceramic cat bowl', 3900, 7, 'cat-bowl-ceramic'],
  ['cat-toy', 'عصا لعب للقطط', 'Cat wand toy', 4500, 4, 'cat-wand-toy'],
  ['bed', 'سرير كلاب من القش', 'Woven dog bed', 22000, 6, 'dog-bed-wicker'],
  ['cat-food', 'علف قطط بالسلمون', 'Salmon cat food', 16500, 2, 'cat-food-kibble'],
  ['dog-collar', 'طوق كلب جلدي', 'Leather dog collar', 7500, 5, 'leather-collar'],
  ['cat-treats', 'مكافآت قطط مقرمشة', 'Crunchy cat treats', 2900, 3, 'cat-treats'],
  ['dog-toy', 'عظمة مطاطية للكلاب', 'Rubber dog bone', 3900, 4, 'dog-rubber-bone'],
  ['dog-bed', 'سرير كلاب مريح', 'Cloud dog bed', 31000, 6, 'dog-bed-blue'],
  ['cat-ball', 'كرة لعب للقطط', 'Cat play ball', 2600, 4, 'cat-ball-toy'],
  ['dog-plush', 'دمية قطنية للكلاب', 'Plush dog toy', 3400, 4, 'dog-plush-toy'],
  ['harness', 'حزام صدر مبطّن', 'Padded dog harness', 11500, 5, 'blue-harness'],
  ['cat-bed', 'سرير قطط دائري', 'Round cat bed', 12500, 6, 'cat-bed-plush'],
  ['dog-grooming', 'مقص تجميل للكلاب', 'Grooming scissors', 6100, 8, 'grooming-trim'],
  ['cat-bed-wicker', 'سلة نوم للقطط', 'Woven cat basket', 14500, 6, 'cat-bed-wicker'],
  ['dog-rope', 'لعبة حبل للكلاب', 'Rope dog toy', 3200, 4, 'dog-rope-toy'],
  ['dog-bowl', 'وعاء ماء متنقل', 'Travel water bowl', 4800, 7, 'travel-bowl'],
  ['dog-collar-red', 'طوق كلب أحمر', 'Red dog collar', 5200, 5, 'red-collar'],
  ['dog-treats', 'بسكويت للكلاب', 'Dog biscuits', 3300, 3, 'dog-biscuits'],
  ['dog-treat-pouch', 'عظام الجبن والبيكون', 'Cheese and bacon bones', 4100, 3, 'dog-treat-pouch'],
];

const baseOf = (slug: string) => names.find((n) => n[0] === slug)?.[5] as string;
const cardImage = (id: string, base: string) => photo(id, `${base}-1`, `${base}-2`);

export const products: S['CustomerProductCard'][] = names.map(([slug, ar, en, price, category, base], index) => ({
  id: `mock-product-${index + 1}`,
  slug,
  name: { ar, en },
  categoryId: `mock-category-${category}`,
  inStock: index !== 5,
  price,
  salePrice: index % 3 === 0 ? Math.round(price * 0.85) : price,
  onSale: index % 3 === 0,
  rating: { average: 4 + (index % 2) * 0.5, count: 12 + index * 3 },
  image: cardImage(`mock-image-${index + 1}`, base),
}));

const category = (n: number, slug: string, ar: string, en: string, textAr: string, textEn: string, file: string): S['CustomerCategory'] => ({
  id: `mock-category-${n}`,
  slug,
  name: { ar, en },
  description: { ar: textAr, en: textEn },
  image: photo(`mock-cat-${n}`, file),
});

export const categories: S['CustomerCategory'][] = [
  category(1, 'dogs', 'طعام الكلاب', 'Dog food', 'طعام جاف وطازج للكلاب', 'Dry and fresh food for dogs', 'category-dog-food'),
  category(2, 'cats', 'طعام القطط', 'Cat food', 'وجبات متوازنة للقطط', 'Balanced meals for cats', 'category-cat-food'),
  category(3, 'treats', 'مكافآت', 'Treats', 'مكافآت لذيذة للتدريب', 'Tasty rewards for training', 'category-treats'),
  category(4, 'toys', 'ألعاب', 'Toys', 'ألعاب للّعب والحركة', 'Toys for play and movement', 'category-toys'),
  category(5, 'walks', 'للتمشية', 'Walks', 'أطواق وأحزمة وأربطة', 'Collars, harnesses and leashes', 'category-leashes-collars'),
  category(6, 'beds', 'أسرّة وراحة', 'Beds and rest', 'أماكن نوم دافئة', 'Warm places to sleep', 'category-beds'),
  category(7, 'bowls', 'أوعية', 'Bowls', 'أوعية طعام وماء', 'Food and water bowls', 'category-bowls'),
  category(8, 'grooming', 'عناية وتجميل', 'Grooming', 'أدوات العناية بالفرو', 'Tools for a happy coat', 'category-grooming'),
];

export const banners: S['CustomerBanner'][] = [
  {
    id: 'mock-banner-1',
    title: { ar: 'كل ما يحبه رفيقك', en: 'Everything your companion loves' },
    subtitle: { ar: 'طعام وألعاب وراحة مختارة بعناية، تصلك حتى باب البيت.', en: 'Food, toys and comfort picked with care, delivered to your door.' },
    image: photo('mock-banner-image-1', 'hero-dog-sofa'),
    ctaLabel: { ar: 'تسوّق الآن', en: 'Shop now' },
    ctaLink: '/products',
  },
];

export const productDetail = (idOrSlug: string): S['CustomerProduct'] | null => {
  const card = products.find((p) => p.slug === idOrSlug || p.id === idOrSlug);
  if (!card) return null;
  const base = baseOf(card.slug);
  const view = (n: number) => photo(`${card.id}-img-${n}`, `${base}-${n}`);
  return {
    id: card.id,
    slug: card.slug,
    name: card.name,
    description: {
      ar: 'منتج عالي الجودة مناسب للاستخدام اليومي، مصنوع من مواد آمنة.\nيناسب جميع الأحجام ويسهل تنظيفه.',
      en: 'A high-quality product for everyday use, made from safe materials.\nSuits every size and is easy to clean.',
    },
    categoryId: card.categoryId,
    status: card.inStock ? 'active' : 'out_of_stock',
    inStock: card.inStock,
    price: card.price,
    salePrice: card.salePrice,
    onSale: card.onSale,
    discount: card.onSale ? { type: 'percentage', value: 15, endsAt: null } : null,
    rating: card.rating,
    isRecommended: false,
    seo: { title: card.name, description: card.name, keywords: { ar: [], en: [] } },
    images: [view(1), view(2), photo(`${card.id}-img-3`, card.slug.startsWith('cat') ? 'hero-cat-window' : 'hero-dog-sofa-alt')],
    video: null,
    variants: [
      { id: `${card.id}-v1`, sku: null, color: { name: { ar: 'بني', en: 'Brown' }, hex: '#8b5a2b' }, size: 'M', inStock: card.inStock, images: [] },
      { id: `${card.id}-v2`, sku: null, color: { name: { ar: 'رمادي', en: 'Grey' }, hex: '#808080' }, size: 'L', inStock: card.inStock, images: [view(2)] },
      { id: `${card.id}-v3`, sku: null, color: { name: { ar: 'رمادي', en: 'Grey' }, hex: '#808080' }, size: 'XL', inStock: false, images: [] },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
};

export const findVariant = (variantId: string) => {
  const productId = variantId.replace(/-v\d+$/, '');
  const card = products.find((p) => p.id === productId);
  const detail = card ? productDetail(card.slug) : null;
  const variant = detail?.variants.find((v) => v.id === variantId);
  return card && detail && variant ? { card, detail, variant } : null;
};
