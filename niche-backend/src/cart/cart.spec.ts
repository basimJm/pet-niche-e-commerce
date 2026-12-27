import { AppError } from '../shared/domain/app-error.js';
import type { Product } from '../products/domain/product.js';
import type { ProductService } from '../products/application/product.service.js';
import type { SettingsService } from '../settings/application/settings.service.js';
import { CartService } from './application/cart.service.js';
import { CartRepository } from './application/cart.repository.js';
import type { Cart } from './domain/cart.js';

class MemoryCarts extends CartRepository {
  items: Cart['items'] = [];
  async find(customerId: string): Promise<Cart> {
    return { customerId, items: [...this.items], updatedAt: null };
  }
  async setItem(_c: string, productId: string, variantId: string, quantity: number) {
    const found = this.items.find((i) => i.variantId === variantId);
    if (found) found.quantity = quantity;
    else this.items.push({ productId, variantId, quantity, addedAt: new Date() });
  }
  async removeItem(_c: string, variantId: string) {
    const before = this.items.length;
    this.items = this.items.filter((i) => i.variantId !== variantId);
    return this.items.length < before;
  }
  async removeItems() {}
  async clear() {
    this.items = [];
  }
}

const product = (over: Partial<Product> = {}) =>
  ({
    id: 'p1',
    price: 10000,
    status: 'active',
    discount: null,
    variants: [{ id: 'v1', quantity: 3, imageIds: [] }],
    ...over,
  }) as unknown as Product;

function setup(p: Product | null, limits = { 'cart.maxItemQuantity': 5, 'order.minOrderValue': 0 }) {
  const repo = new MemoryCarts();
  const products = {
    getPublic: async () => {
      if (!p) throw new AppError('RESOURCE_NOT_FOUND');
      return p;
    },
    getPublicByIds: async () => (p ? [p] : []),
  } as unknown as ProductService;
  const settings = { get: async (k: keyof typeof limits) => limits[k] } as unknown as SettingsService;
  return { repo, service: new CartService(repo, products, settings) };
}

describe('CartService', () => {
  it('merges repeated adds and prices from the product', async () => {
    const { service } = setup(product());
    await service.add('c', 'p1', 'v1', 1);
    const cart = await service.add('c', 'p1', 'v1', 1);
    expect(cart.lines).toHaveLength(1);
    expect(cart).toMatchObject({ itemCount: 2, subtotal: 20000, checkoutReady: true });
  });

  it('rejects more than the stock or the per-item limit', async () => {
    const { service } = setup(product());
    await expect(service.add('c', 'p1', 'v1', 4)).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    const limited = setup(product({ variants: [{ id: 'v1', quantity: 50, imageIds: [] }] } as never), { 'cart.maxItemQuantity': 2, 'order.minOrderValue': 0 });
    await expect(limited.service.add('c', 'p1', 'v1', 3)).rejects.toMatchObject({ code: 'CART_QUANTITY_LIMIT' });
  });

  it('rejects unknown variants and sold-out products', async () => {
    await expect(setup(product()).service.add('c', 'p1', 'other', 1)).rejects.toMatchObject({ code: 'CATALOG_REFERENCE_INVALID' });
    const sold = setup(product({ status: 'out_of_stock' }));
    await expect(sold.service.add('c', 'p1', 'v1', 1)).rejects.toMatchObject({ code: 'PRODUCT_UNAVAILABLE' });
  });

  it('flags lines whose stock dropped and applies the minimum order value', async () => {
    const { service, repo } = setup(product(), { 'cart.maxItemQuantity': 5, 'order.minOrderValue': 50000 });
    await repo.setItem('c', 'p1', 'v1', 4);
    const cart = await service.get('c');
    expect(cart.lines[0]).toMatchObject({ issue: 'insufficient_stock', maxQuantity: 3 });
    expect(cart).toMatchObject({ meetsMinimumOrder: false, checkoutReady: false });
  });

  it('drops lines of products that are no longer public', async () => {
    const { service, repo } = setup(null);
    await repo.setItem('c', 'p1', 'v1', 1);
    expect((await service.get('c')).lines).toEqual([]);
  });

  it('refuses to update or remove a line that is not in the cart', async () => {
    const { service } = setup(product());
    await expect(service.update('c', 'v1', 1)).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
    await expect(service.remove('c', 'v1')).rejects.toMatchObject({ code: 'RESOURCE_NOT_FOUND' });
  });
});
