import { failure, ok, route, type MockRoute } from '@niche/api-client/mocks';
import { findVariant, products } from '../fixtures';
import { areas, buildOrder, MAX_ITEM_QUANTITY, MIN_ORDER_VALUE } from '../fixtures-shop';
import { authed, created, emptyScenario, notFound, paged, validation, type S } from '../helpers';
import { getState, mutate, type MockState } from '../state';

const CLOSED = ['DELIVERED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED', 'RETURNED', 'REFUNDED'];

const line = (item: MockState['cart'][number]): S['CustomerCartLine'] | null => {
  const found = findVariant(item.variantId);
  if (!found) return null;
  const { card, variant } = found;
  return {
    variantId: variant.id,
    product: card,
    variant: { id: variant.id, sku: variant.sku, color: variant.color, size: variant.size, image: variant.images[0] ?? null },
    quantity: item.quantity,
    maxQuantity: MAX_ITEM_QUANTITY,
    unitPrice: card.price,
    salePrice: card.salePrice,
    lineTotal: card.salePrice * item.quantity,
    issue: variant.inStock ? null : 'unavailable',
  };
};

export function cartView(state: MockState): S['CustomerCart'] {
  const items = state.cart.map(line).filter((l): l is S['CustomerCartLine'] => l !== null);
  const valid = items.filter((l) => l.issue === null);
  const subtotal = valid.reduce((sum, l) => sum + l.lineTotal, 0);
  const meets = subtotal >= MIN_ORDER_VALUE;
  return { items, itemCount: valid.reduce((sum, l) => sum + l.quantity, 0), subtotal, minOrderValue: MIN_ORDER_VALUE, meetsMinimumOrder: meets, checkoutReady: items.length > 0 && valid.length === items.length && meets };
}

const withProduct = (review: S['CustomerOwnReview']): S['CustomerOwnReviewListItem'] => {
  const product = products.find((p) => p.id === review.productId);
  return { ...review, productName: product?.name ?? null, productSlug: product?.slug ?? null };
};

const quantityOf = (value: unknown): number | null => (Number.isInteger(value) && (value as number) >= 1 ? (value as number) : null);

const summary = (o: S['CustomerOrder']): S['CustomerOrderSummary'] => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, createdAt: o.createdAt, itemCount: o.itemCount, total: o.total, canCancel: o.canCancel });

type PlaceBody = { addressId?: string; buyNow?: { productId?: string; variantId?: string; quantity?: number }; expectedTotal?: number };

export const shopRoutes = (): MockRoute[] => [
  route('GET', '/customer/cart', authed(() => ok(cartView(getState())))),
  route('POST', '/customer/cart/items', authed(async ({ body }) => {
    const input = ((await body()) ?? {}) as { productId?: string; variantId?: string; quantity?: number };
    const quantity = quantityOf(input.quantity);
    if (!quantity) return validation('quantity');
    const product = products.find((p) => p.id === input.productId);
    if (!product) return notFound('Product');
    const found = findVariant(String(input.variantId));
    if (!found || found.card.id !== product.id) return failure(422, 'CATALOG_REFERENCE_INVALID', 'The variant does not belong to the product.');
    if (!found.variant.inStock) return failure(409, 'PRODUCT_UNAVAILABLE', 'This product is out of stock.');
    const existing = getState().cart.find((c) => c.variantId === found.variant.id);
    if ((existing?.quantity ?? 0) + quantity > MAX_ITEM_QUANTITY) return failure(422, 'CART_QUANTITY_LIMIT', `You can order at most ${MAX_ITEM_QUANTITY} of one item.`);
    return created(
      mutate((state) => {
        const current = state.cart.find((c) => c.variantId === found.variant.id);
        if (current) current.quantity += quantity;
        else state.cart.push({ productId: product.id, variantId: found.variant.id, quantity });
        return cartView(state);
      }),
    );
  })),
  route('PATCH', '/customer/cart/items/:variantId', authed(async ({ params, body }) => {
    const quantity = quantityOf(((await body()) as { quantity?: number } | null)?.quantity);
    if (!quantity) return validation('quantity');
    if (!getState().cart.some((c) => c.variantId === params.variantId)) return notFound('Cart item');
    if (quantity > MAX_ITEM_QUANTITY) return failure(422, 'CART_QUANTITY_LIMIT', `You can order at most ${MAX_ITEM_QUANTITY} of one item.`);
    return ok(mutate((state) => {
      (state.cart.find((c) => c.variantId === params.variantId) as { quantity: number }).quantity = quantity;
      return cartView(state);
    }));
  })),
  route('DELETE', '/customer/cart/items/:variantId', authed(({ params }) => {
    if (!getState().cart.some((c) => c.variantId === params.variantId)) return notFound('Cart item');
    return ok(mutate((state) => {
      state.cart = state.cart.filter((c) => c.variantId !== params.variantId);
      return cartView(state);
    }));
  })),
  route('DELETE', '/customer/cart', authed(() => {
    mutate((state) => {
      state.cart = [];
    });
    return ok({ cleared: true });
  })),

  route('GET', '/customer/wishlist', authed((c) => {
    const ids = getState().wishlist;
    return paged(emptyScenario(c) ? [] : ids.map((id) => products.find((p) => p.id === id)).filter((p): p is S['CustomerProductCard'] => !!p), c.query);
  })),
  route('POST', '/customer/wishlist', authed(async ({ body }) => {
    const id = ((await body()) as { productId?: string } | null)?.productId;
    if (!id) return validation('productId');
    if (!products.some((p) => p.id === id)) return notFound('Product');
    mutate((state) => {
      if (!state.wishlist.includes(id)) state.wishlist.unshift(id);
    });
    return ok({ saved: true });
  })),
  route('DELETE', '/customer/wishlist/:productId', authed(({ params }) => {
    if (!getState().wishlist.includes(params.productId as string)) return notFound('Wishlist item');
    mutate((state) => {
      state.wishlist = state.wishlist.filter((id) => id !== params.productId);
    });
    return ok({ removed: true });
  })),

  route('GET', '/customer/orders', authed((c) => {
    const group = c.query.get('group');
    const sort = c.query.get('sort') ?? '-createdAt';
    const list = getState().orders.filter((o) => !group || (group === 'closed') === CLOSED.includes(o.status));
    const key = sort.replace('-', '') as 'createdAt' | 'total';
    list.sort((a, b) => (sort.startsWith('-') ? -1 : 1) * (a[key] < b[key] ? -1 : 1));
    return paged(list.map(summary), c.query, {}, 10);
  })),
  route('GET', '/customer/orders/:idOrNumber', authed(({ params }) => {
    const found = getState().orders.find((o) => o.id === params.idOrNumber || o.orderNumber === params.idOrNumber);
    return found ? ok(found) : notFound('Order');
  })),
  route('POST', '/customer/orders/:idOrNumber/cancel', authed(({ params }) => {
    const found = getState().orders.find((o) => o.id === params.idOrNumber || o.orderNumber === params.idOrNumber);
    if (!found) return notFound('Order');
    if (!found.canCancel) return failure(409, 'ORDER_CANNOT_CANCEL', 'This order can no longer be cancelled.');
    return created(mutate((state) => {
      const order = state.orders.find((o) => o.id === found.id) as S['CustomerOrder'];
      order.status = 'CANCELLED';
      order.canCancel = false;
      order.timeline.push({ status: 'CANCELLED', at: new Date().toISOString() });
      return order;
    }));
  })),
  route('POST', '/customer/orders', authed(async ({ request, body }) => {
    const key = request.headers.get('idempotency-key');
    if (!key) return failure(422, 'IDEMPOTENCY_KEY_REQUIRED', 'The Idempotency-Key header is required.');
    const input = ((await body()) ?? {}) as PlaceBody;
    const fingerprint = JSON.stringify(input);
    const state = getState();
    const previous = state.idempotency[key];
    if (previous) {
      if (previous.fingerprint !== fingerprint) return failure(422, 'IDEMPOTENCY_KEY_REUSED', 'This key was used for a different order.');
      return created(state.orders.find((o) => o.id === previous.orderId));
    }
    const address = state.addresses.find((a) => a.id === input.addressId);
    if (!address) return notFound('Address');
    const lines = input.buyNow ? [{ productId: input.buyNow.productId as string, variantId: input.buyNow.variantId as string, quantity: input.buyNow.quantity as number }] : state.cart;
    if (lines.length === 0) return failure(422, 'CART_EMPTY', 'Your cart is empty.');
    const resolved = lines.map((l) => ({ l, found: findVariant(l.variantId) }));
    if (resolved.some((r) => !r.found || !r.found.variant.inStock)) return failure(409, 'PRODUCT_UNAVAILABLE', 'A product in your order is no longer available.');
    const subtotal = resolved.reduce((sum, r) => sum + (r.found as NonNullable<typeof r.found>).card.salePrice * r.l.quantity, 0);
    if (subtotal < MIN_ORDER_VALUE) return failure(422, 'ORDER_MIN_VALUE_NOT_MET', 'The order is below the minimum value.');
    const fee = areas.find((a) => a.id === address.areaId)?.deliveryFee as number;
    if (input.expectedTotal !== undefined && input.expectedTotal !== subtotal + fee) return failure(409, 'ORDER_TOTAL_CHANGED', 'The total changed. Review your order and try again.');
    return created(mutate((next) => {
      const number = next.counter++;
      const order = buildOrder({ id: `mock-order-${number}`, number: `ORD-${String(number).padStart(6, '0')}`, status: 'RECEIVED', createdAt: new Date().toISOString(), canCancel: true, lines: [], timeline: ['RECEIVED'] }, address, fee);
      order.items = resolved.map(({ l, found }, index) => {
        const { card, variant } = found as NonNullable<typeof found>;
        return { id: `${order.id}-item-${index}`, productId: card.id, variantId: variant.id, name: card.name, variant: { color: (variant.color as NonNullable<typeof variant.color>).name as never, size: variant.size as string }, image: card.image, quantity: l.quantity, unitPrice: card.price, salePrice: card.salePrice, lineTotal: card.salePrice * l.quantity };
      });
      order.itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0);
      order.subtotal = subtotal;
      order.discountAmount = order.items.reduce((sum, i) => sum + (i.unitPrice - i.salePrice) * i.quantity, 0);
      order.total = subtotal + fee;
      next.orders.unshift(order);
      next.idempotency[key] = { fingerprint, orderId: order.id };
      if (!input.buyNow) next.cart = [];
      return order;
    }));
  })),

  route('GET', '/customer/notifications', authed((c) => {
    const unreadOnly = c.query.get('unread') === 'true';
    const all = getState().notifications;
    return paged(all.filter((n) => !unreadOnly || !n.read), c.query, { unread: all.filter((n) => !n.read).length }, 10);
  })),
  route('GET', '/customer/notifications/unread-count', authed(() => ok({ unread: getState().notifications.filter((n) => !n.read).length }))),
  route('POST', '/customer/notifications/read-all', authed(() => ok({ updated: mutate((state) => {
    const unread = state.notifications.filter((n) => !n.read);
    for (const n of unread) n.read = true;
    return unread.length;
  }) }))),
  route('POST', '/customer/notifications/:id/read', authed(({ params }) => {
    if (!getState().notifications.some((n) => n.id === params.id)) return notFound('Notification');
    mutate((state) => {
      (state.notifications.find((n) => n.id === params.id) as S['CustomerNotification']).read = true;
    });
    return ok({ id: params.id, read: true });
  })),

  route('GET', '/customer/reviews', authed((c) => paged([...getState().reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => withProduct(r)), c.query, {}, 10))),
  route('GET', '/customer/products/:idOrSlug/reviews/me', authed(({ params }) => {
    const product = products.find((p) => p.slug === params.idOrSlug || p.id === params.idOrSlug);
    const mine = getState().reviews.find((r) => r.productId === product?.id);
    return mine ? ok(mine) : notFound('Review');
  })),
  route('PUT', '/customer/products/:idOrSlug/reviews/me', authed(async ({ params, body }) => {
    const product = products.find((p) => p.slug === params.idOrSlug || p.id === params.idOrSlug);
    if (!product) return notFound('Product');
    const input = ((await body()) ?? {}) as { rating?: number; comment?: string };
    if (!Number.isInteger(input.rating) || (input.rating as number) < 1 || (input.rating as number) > 5) return validation('rating', 'Rating must be between 1 and 5.');
    if ((input.comment ?? '').length > 2000) return validation('comment', 'The comment is too long.');
    const { review, createdNew } = mutate((state) => {
      const existing = state.reviews.find((r) => r.productId === product.id);
      const now = new Date().toISOString();
      if (existing) {
        Object.assign(existing, { rating: input.rating, comment: input.comment ?? '', editedAt: now });
        return { review: existing, createdNew: false };
      }
      const fresh: S['CustomerOwnReview'] = { id: `mock-my-review-${state.counter++}`, productId: product.id, rating: input.rating as number, comment: input.comment ?? '', hidden: false, createdAt: now, editedAt: null };
      state.reviews.unshift(fresh);
      return { review: fresh, createdNew: true };
    });
    return ok(review, { created: createdNew });
  })),

  route('GET', '/customer/search/recent', authed(({ scenario }) => ok(scenario === 'empty' ? [] : getState().recent))),
  route('DELETE', '/customer/search/recent/:id', authed(({ params }) => {
    if (!getState().recent.some((r) => r.id === params.id)) return notFound('Search');
    mutate((state) => {
      state.recent = state.recent.filter((r) => r.id !== params.id);
    });
    return ok({ deleted: true });
  })),
  route('DELETE', '/customer/search/recent', authed(() => {
    mutate((state) => {
      state.recent = [];
    });
    return ok({ cleared: true });
  })),
];
