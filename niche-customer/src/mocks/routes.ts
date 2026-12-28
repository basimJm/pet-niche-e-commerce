import { failure, ok, page, route, type MockRoute } from '@niche/api-client/mocks';
import { banners, categories, productDetail, products } from './fixtures';

/** Customer API mock routes. Static paths come before `:idOrSlug`. */
export const customerRoutes = (): MockRoute[] => [
  route('GET', '/customer/banners', ({ scenario }) => ok(scenario === 'empty' ? [] : banners)),
  route('GET', '/customer/categories', ({ scenario }) => ok(scenario === 'empty' ? [] : categories)),
  route('GET', '/customer/products', ({ query, scenario }) => {
    const categoryId = query.get('categoryId');
    const list = products.filter((p) => !categoryId || p.categoryId === categoryId);
    return page(scenario === 'empty' ? [] : list);
  }),
  ...['new-arrivals', 'best-sellers', 'recommended'].map((name) =>
    route('GET', `/customer/products/${name}`, ({ scenario }) => ok(scenario === 'empty' ? [] : products.slice(0, 6))),
  ),
  route('GET', '/customer/products/:idOrSlug', ({ params }) => {
    const product = productDetail(params.idOrSlug as string);
    return product ? ok(product) : failure(404, 'RESOURCE_NOT_FOUND', 'Product not found');
  }),
];
