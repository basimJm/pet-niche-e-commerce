import { failure, ok, route, type MockRoute } from '@niche/api-client/mocks';
import { banners, categories, productDetail, products } from '../fixtures';
import { areas, cities, pageLinks, pages, popularSearches, seedReviews } from '../fixtures-shop';
import { emptyScenario, isSignedIn, notFound, paged, validation, type S } from '../helpers';
import { getState, mutate } from '../state';

type Card = S['CustomerProductCard'];

const order = (card: Card) => products.indexOf(card);

/** Filters and sorts cards like `GET /customer/products` (default newest first, price uses the sale price). */
export function filterProducts(query: URLSearchParams, source: Card[] = products): Card[] {
  const categorySlug = query.get('categorySlug');
  const categoryId = query.get('categoryId') ?? categories.find((c) => c.slug === categorySlug)?.id;
  const min = query.get('minPrice');
  const max = query.get('maxPrice');
  const availability = query.get('availability');
  const list = source.filter(
    (p) =>
      (!(categoryId || categorySlug) || p.categoryId === categoryId) &&
      (min === null || p.salePrice >= Number(min)) &&
      (max === null || p.salePrice <= Number(max)) &&
      (availability === null || (availability === 'in_stock') === p.inStock),
  );
  const sort = query.get('sort') ?? '-createdAt';
  const direction = sort.startsWith('-') ? -1 : 1;
  const key = sort.replace('-', '');
  return [...list].sort((a, b) => direction * (key === 'price' ? a.salePrice - b.salePrice : order(b) - order(a)));
}

const summary = (productId: string): S['CustomerRatingSummary'] => {
  const mine = getState().reviews.find((r) => r.productId === productId && !r.hidden);
  const ratings = [...seedReviews(productId).map((r) => r.rating), ...(mine ? [mine.rating] : [])];
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const rating of ratings) distribution[rating as 1] += 1;
  const average = ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : 0;
  return { average, count: ratings.length, distribution };
};

export const catalogRoutes = (): MockRoute[] => [
  route('GET', '/customer/sitemap/products', (c) => paged(emptyScenario(c) ? [] : products.map((p) => ({ slug: p.slug, updatedAt: '2026-12-01T10:00:00.000Z' })), c.query, {}, 5000)),
  route('GET', '/customer/banners', (c) => ok(emptyScenario(c) ? [] : banners)),
  route('GET', '/customer/categories', (c) => ok(emptyScenario(c) ? [] : categories)),
  route('GET', '/customer/categories/:idOrSlug', ({ params }) => {
    const found = categories.find((x) => x.id === params.idOrSlug || x.slug === params.idOrSlug);
    return found ? ok(found) : notFound('Category');
  }),
  route('GET', '/customer/products', (c) => paged(emptyScenario(c) ? [] : filterProducts(c.query), c.query)),
  route('GET', '/customer/products/new-arrivals', (c) => paged(emptyScenario(c) ? [] : filterProducts(c.query), c.query)),
  route('GET', '/customer/products/best-sellers', (c) => ok(emptyScenario(c) ? [] : products.slice(2, 8))),
  route('GET', '/customer/products/recommended', (c) => ok(emptyScenario(c) ? [] : products.slice(0, 6))),
  route('GET', '/customer/products/:idOrSlug', ({ params }) => {
    const product = productDetail(params.idOrSlug as string);
    return product ? ok(product) : failure(404, 'RESOURCE_NOT_FOUND', 'Product not found');
  }),
  route('GET', '/customer/products/:idOrSlug/related', (c) => {
    const base = products.find((p) => p.slug === c.params.idOrSlug || p.id === c.params.idOrSlug);
    if (!base) return notFound('Product');
    const others = products.filter((p) => p.id !== base.id);
    const same = others.filter((p) => p.categoryId === base.categoryId);
    return ok(emptyScenario(c) ? [] : [...same, ...others.filter((p) => !same.includes(p))].slice(0, 4));
  }),
  route('GET', '/customer/products/:idOrSlug/reviews', (c) => {
    const base = products.find((p) => p.slug === c.params.idOrSlug || p.id === c.params.idOrSlug);
    if (!base) return notFound('Product');
    const sort = c.query.get('sort') ?? '-createdAt';
    const rating = c.query.get('rating');
    const mine = getState().reviews.find((r) => r.productId === base.id && !r.hidden);
    const all: S['CustomerReview'][] = [
      ...(mine ? [{ id: mine.id, authorName: 'Omar H.', rating: mine.rating, comment: mine.comment, verifiedBuyer: true, createdAt: mine.createdAt, editedAt: mine.editedAt }] : []),
      ...(emptyScenario(c) ? [] : seedReviews(base.id)),
    ].filter((r) => !rating || r.rating === Number(rating));
    const key = sort.replace('-', '') as 'rating' | 'createdAt';
    all.sort((a, b) => (sort.startsWith('-') ? -1 : 1) * (a[key] < b[key] ? -1 : 1));
    return paged(all, c.query, { summary: emptyScenario(c) ? { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } } : summary(base.id) }, 5);
  }),
  route('GET', '/customer/search', (c) => {
    const q = (c.query.get('q') ?? '').trim();
    if (q.length < 2 || q.length > 100) return validation('q');
    if (q === 'offline-search') return failure(503, 'SEARCH_UNAVAILABLE', 'Search is temporarily unavailable.');
    const lower = q.toLowerCase();
    const matches = emptyScenario(c) ? [] : products.filter((p) => p.name.en.toLowerCase().includes(lower) || p.name.ar.includes(q));
    const sort = c.query.get('sort');
    const list = filterProducts(new URLSearchParams([...c.query.entries()].filter(([k]) => k !== 'sort').concat(sort && sort !== 'relevance' ? [['sort', sort]] : [])), matches);
    if (isSignedIn(c.request) && Number(c.query.get('page') ?? 1) === 1) {
      mutate((state) => {
        state.recent = [{ id: `mock-recent-${state.counter++}`, query: q, searchedAt: new Date().toISOString() }, ...state.recent.filter((r) => r.query !== q)].slice(0, 10);
      });
    }
    return paged(list, c.query, list.length === 0 ? { popularSearches } : {});
  }),
  route('GET', '/customer/search/suggestions', (c) => {
    const q = (c.query.get('q') ?? '').trim().toLowerCase();
    if (q.length < 2 || emptyScenario(c)) return ok([]);
    return ok(products.filter((p) => p.name.en.toLowerCase().includes(q) || p.name.ar.includes(q)).slice(0, 5).map((p) => ({ id: p.id, slug: p.slug, name: p.name })));
  }),
  route('GET', '/customer/search/popular', (c) => ok(emptyScenario(c) ? [] : popularSearches)),
  route('GET', '/customer/pages', (c) => ok(emptyScenario(c) ? [] : pageLinks())),
  route('GET', '/customer/pages/:slug', ({ params }) => {
    const found = pages(params.slug as string);
    return found ? ok(found) : notFound('Page');
  }),
  route('GET', '/customer/locations/cities', (c) => ok(emptyScenario(c) ? [] : cities)),
  route('GET', '/customer/locations/cities/:cityId/areas', ({ params }) =>
    cities.some((x) => x.id === params.cityId) ? ok(areas.filter((a) => a.cityId === params.cityId)) : notFound('City'),
  ),
];
