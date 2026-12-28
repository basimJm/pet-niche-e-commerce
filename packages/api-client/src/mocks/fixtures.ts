import type { components } from '../generated/customer';

type S = components['schemas'];

/** Mock data lives only in this folder; it is imported only when APP_ENV is `mock`. */
export const MOCK_MARKER = 'niche-mock-data-marker';

const svg = (hue: number, label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="hsl(${hue} 55% 82%)"/><circle cx="400" cy="360" r="190" fill="hsl(${hue} 50% 62%)"/><text x="400" y="650" font-size="56" text-anchor="middle" fill="hsl(${hue} 40% 25%)" font-family="sans-serif">${label}</text></svg>`,
  )}`;

export const image = (id: string, hue: number, label: string): S['ImageMedia'] => {
  const url = svg(hue, label);
  return { id, kind: 'image', width: 800, height: 800, urls: { thumb: url, medium: url, large: url } };
};

const names: [string, string, string, number, number][] = [
  ['dog-food', 'علف كلاب بالدجاج', 'Chicken dog food', 18500, 20],
  ['cat-tree', 'شجرة تسلّق للقطط', 'Cat climbing tree', 42000, 15],
  ['leash', 'رباط كلب مريح', 'Comfort dog leash', 6500, 25],
  ['bird-cage', 'قفص طيور واسع', 'Spacious bird cage', 31000, 30],
  ['fish-tank', 'حوض أسماك صغير', 'Small fish tank', 27500, 40],
  ['cat-toy', 'لعبة قطط تفاعلية', 'Interactive cat toy', 4500, 55],
  ['bed', 'سرير ناعم للحيوانات', 'Soft pet bed', 22000, 65],
  ['bowl', 'وعاء طعام ستانلس', 'Steel food bowl', 3500, 80],
];

export const products: S['CustomerProductCard'][] = names.map(([slug, ar, en, price, hue], index) => ({
  id: `mock-product-${index + 1}`,
  slug,
  name: { ar, en },
  categoryId: index % 2 === 0 ? 'mock-category-1' : 'mock-category-2',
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

export const productDetail = (slug: string): S['CustomerProduct'] | null => {
  const card = products.find((p) => p.slug === slug);
  if (!card) return null;
  return {
    id: card.id,
    slug: card.slug,
    name: card.name,
    description: {
      ar: 'منتج عالي الجودة مناسب للاستخدام اليومي، مصنوع من مواد آمنة.',
      en: 'A high-quality product for everyday use, made from safe materials.',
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
    images: [card.image as S['ImageMedia']],
    video: null,
    variants: [
      { id: `${card.id}-v1`, sku: null, color: { name: { ar: 'بني', en: 'Brown' }, hex: '#8b5a2b' }, size: 'M', inStock: card.inStock, images: [] },
      { id: `${card.id}-v2`, sku: null, color: { name: { ar: 'رمادي', en: 'Grey' }, hex: '#808080' }, size: 'L', inStock: card.inStock, images: [] },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
};
