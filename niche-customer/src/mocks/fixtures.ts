import type { CustomerComponents as components } from '@niche/api-client';

type S = components['schemas'];

/** Mock data lives only in this folder; it is imported only when APP_ENV is `mock`. */

const svg = (hue: number, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="hsl(${hue} 55% 82%)"/><circle cx="400" cy="360" r="190" fill="hsl(${hue} 50% 62%)"/><text x="400" y="650" font-size="56" text-anchor="middle" fill="hsl(${hue} 40% 25%)" font-family="sans-serif">${label}</text></svg>`,
  )}`;

export const image = (id: string, hue: number, label: string): S['ImageMedia'] => {
  const url = svg(hue, label);
  return { id, kind: 'image', width: 800, height: 800, urls: { thumb: url, medium: url, large: url } };
};

/** slug, Arabic name, English name, price in fils, hue, category index (0 dogs, 1 cats, 2 birds) */
const names: [string, string, string, number, number, number][] = [
  ['dog-food', 'علف كلاب بالدجاج', 'Chicken dog food', 18500, 20, 0],
  ['cat-tree', 'شجرة تسلّق للقطط', 'Cat climbing tree', 42000, 15, 1],
  ['leash', 'رباط كلب مريح', 'Comfort dog leash', 6500, 25, 0],
  ['bird-cage', 'قفص طيور واسع', 'Spacious bird cage', 31000, 30, 2],
  ['fish-tank', 'حوض أسماك صغير', 'Small fish tank', 27500, 40, 2],
  ['cat-toy', 'لعبة قطط تفاعلية', 'Interactive cat toy', 4500, 55, 1],
  ['bed', 'سرير ناعم للحيوانات', 'Soft pet bed', 22000, 65, 0],
  ['bowl', 'وعاء طعام ستانلس', 'Steel food bowl', 3500, 80, 1],
  ['dog-collar', 'طوق كلب جلدي', 'Leather dog collar', 7500, 100, 0],
  ['cat-food', 'علف قطط بالسلمون', 'Salmon cat food', 16500, 120, 1],
  ['bird-seed', 'بذور طيور مشكلة', 'Mixed bird seed', 5200, 140, 2],
  ['dog-toy', 'عظمة مطاطية للكلاب', 'Rubber dog bone', 3900, 160, 0],
  ['cat-litter', 'رمل قطط ناعم', 'Fine cat litter', 8800, 180, 1],
  ['bird-perch', 'عود جلوس للطيور', 'Bird perch', 2800, 200, 2],
  ['dog-coat', 'معطف شتوي للكلاب', 'Winter dog coat', 15500, 220, 0],
  ['cat-bed', 'سرير قطط دائري', 'Round cat bed', 12500, 240, 1],
  ['dog-shampoo', 'شامبو كلاب لطيف', 'Gentle dog shampoo', 6100, 260, 0],
  ['cat-scratcher', 'خدّاشة قطط كرتون', 'Cardboard cat scratcher', 4200, 280, 1],
  ['bird-toy', 'لعبة طيور بجرس', 'Bird bell toy', 2400, 300, 2],
  ['dog-bowl', 'وعاء ماء متنقل', 'Travel water bowl', 4800, 320, 0],
  ['cat-carrier', 'حقيبة نقل للقطط', 'Cat carrier', 24500, 340, 1],
  ['dog-treats', 'مكافآت تدريب للكلاب', 'Dog training treats', 3300, 10, 0],
  ['fish-food', 'طعام أسماك مجفف', 'Dried fish food', 2100, 50, 2],
  ['cat-brush', 'فرشاة قطط', 'Cat grooming brush', 3600, 90, 1],
].map((row) => row as [string, string, string, number, number, number]);

export const products: S['CustomerProductCard'][] = names.map(([slug, ar, en, price, hue, category], index) => ({
  id: `mock-product-${index + 1}`,
  slug,
  name: { ar, en },
  categoryId: `mock-category-${category + 1}`,
  inStock: index !== 5,
  price,
  salePrice: index % 3 === 0 ? Math.round(price * 0.85) : price,
  onSale: index % 3 === 0,
  rating: { average: 4 + (index % 2) * 0.5, count: 12 + index * 3 },
  image: image(`mock-image-${index + 1}`, hue, en),
}));

export const categories: S['CustomerCategory'][] = [
  { id: 'mock-category-1', slug: 'dogs', name: { ar: 'كلاب', en: 'Dogs' }, description: { ar: 'كل ما يخص الكلاب', en: 'Everything for dogs' }, image: image('mock-cat-1', 18, 'Dogs') },
  { id: 'mock-category-2', slug: 'cats', name: { ar: 'قطط', en: 'Cats' }, description: { ar: 'كل ما يخص القطط', en: 'Everything for cats' }, image: image('mock-cat-2', 200, 'Cats') },
  { id: 'mock-category-3', slug: 'birds', name: { ar: 'طيور', en: 'Birds' }, description: { ar: 'مستلزمات الطيور', en: 'Bird supplies' }, image: image('mock-cat-3', 90, 'Birds') },
];

export const banners: S['CustomerBanner'][] = [
  {
    id: 'mock-banner-1',
    title: { ar: 'خصم على أعلاف الكلاب', en: 'Savings on dog food' },
    subtitle: { ar: 'لفترة محدودة', en: 'For a limited time' },
    image: image('mock-banner-image-1', 30, 'Sale'),
    ctaLabel: { ar: 'تسوّق الآن', en: 'Shop now' },
    ctaLink: '/products',
  },
];

const hueOf = (slug: string) => names.find((n) => n[0] === slug)?.[4] as number;

export const productDetail = (idOrSlug: string): S['CustomerProduct'] | null => {
  const card = products.find((p) => p.slug === idOrSlug || p.id === idOrSlug);
  if (!card) return null;
  const slug = card.slug;
  const hue = hueOf(slug);
  const extra = (n: number) => image(`${card.id}-img-${n}`, (hue + 40 * n) % 360, card.name.en);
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
    images: [card.image as S['ImageMedia'], extra(1), extra(2)],
    video: null,
    variants: [
      { id: `${card.id}-v1`, sku: null, color: { name: { ar: 'بني', en: 'Brown' }, hex: '#8b5a2b' }, size: 'M', inStock: card.inStock, images: [] },
      { id: `${card.id}-v2`, sku: null, color: { name: { ar: 'رمادي', en: 'Grey' }, hex: '#808080' }, size: 'L', inStock: card.inStock, images: [extra(3)] },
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
