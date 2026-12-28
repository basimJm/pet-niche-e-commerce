import { unwrap, unwrapPage } from '@niche/api-client';
import type { Locale } from '@niche/core';
import type { Services } from '../application/ports';
import { isNotFound } from '../application/errors';
import { withMeta } from './envelope';
import { getBrowserApi } from './http';
import { settings } from './settings';

const P = '/api/v1/customer';

/** Gateways for everything private or interactive. They share one in-memory session per tab. */
export function createBrowserServices(locale: Locale): Services {
  const { client, session } = getBrowserApi(locale);
  return {
    products: { get: (idOrSlug) => unwrap(client.GET(`${P}/products/{idOrSlug}`, { params: { path: { idOrSlug } } })) },
    auth: {
      requestOtp: (phone) => unwrap(client.POST(`${P}/auth/otp/request`, { body: { phone } })),
      async verifyOtp(phone, code) {
        const data = await unwrap(client.POST(`${P}/auth/otp/verify`, { body: { phone, code } }));
        if (data.isNewUser) return { isNewUser: true, registrationToken: data.registrationToken };
        session.setToken(data.accessToken);
        return { isNewUser: false, customer: data.customer };
      },
      async register(input) {
        const data = await unwrap(client.POST(`${P}/auth/register/complete`, { body: input }));
        session.setToken(data.accessToken);
        return data.customer;
      },
      async restore() {
        if ((await session.refresh()) === null) return null;
        return unwrap(client.GET(`${P}/me`));
      },
      async logout() {
        try {
          await unwrap(client.POST(`${P}/auth/logout`));
        } finally {
          session.setToken(null);
        }
      },
      async logoutAll() {
        try {
          await unwrap(client.POST(`${P}/auth/logout-all`));
        } finally {
          session.setToken(null);
        }
      },
      updateProfile: (body) => unwrap(client.PATCH(`${P}/me`, { body })),
    },
    cart: {
      get: () => unwrap(client.GET(`${P}/cart`)),
      add: (productId, variantId, quantity) => unwrap(client.POST(`${P}/cart/items`, { body: { productId, variantId, quantity } })),
      setQuantity: (variantId, quantity) => unwrap(client.PATCH(`${P}/cart/items/{variantId}`, { params: { path: { variantId } }, body: { quantity } })),
      remove: (variantId) => unwrap(client.DELETE(`${P}/cart/items/{variantId}`, { params: { path: { variantId } } })),
      async clear() {
        await unwrap(client.DELETE(`${P}/cart`));
      },
    },
    wishlist: {
      list: (page, limit) => unwrapPage(client.GET(`${P}/wishlist`, { params: { query: { page, limit } } })),
      async ids() {
        return (await unwrapPage(client.GET(`${P}/wishlist`, { params: { query: { limit: settings.wishlistIdsLimit } } }))).items.map((p) => p.id);
      },
      async add(productId) {
        await unwrap(client.POST(`${P}/wishlist`, { body: { productId } }));
      },
      async remove(productId) {
        await unwrap(client.DELETE(`${P}/wishlist/{productId}`, { params: { path: { productId } } }));
      },
    },
    orders: {
      list: (query) => unwrapPage(client.GET(`${P}/orders`, { params: { query } })),
      get: (idOrNumber) => unwrap(client.GET(`${P}/orders/{idOrNumber}`, { params: { path: { idOrNumber } } })),
      cancel: (idOrNumber) => unwrap(client.POST(`${P}/orders/{idOrNumber}/cancel`, { params: { path: { idOrNumber } } })),
      place: (body, key) => unwrap(client.POST(`${P}/orders`, { body, params: { header: { 'Idempotency-Key': key } } })),
    },
    addresses: {
      list: () => unwrap(client.GET(`${P}/addresses`)),
      create: (body) => unwrap(client.POST(`${P}/addresses`, { body })),
      update: (id, body) => unwrap(client.PATCH(`${P}/addresses/{id}`, { params: { path: { id } }, body })),
      async remove(id) {
        await unwrap(client.DELETE(`${P}/addresses/{id}`, { params: { path: { id } } }));
      },
      makeDefault: (id) => unwrap(client.POST(`${P}/addresses/{id}/default`, { params: { path: { id } } })),
      cities: () => unwrap(client.GET(`${P}/locations/cities`)),
      areas: (cityId) => unwrap(client.GET(`${P}/locations/cities/{cityId}/areas`, { params: { path: { cityId } } })),
    },
    notifications: {
      async list(query) {
        const { data, meta } = await withMeta(client.GET(`${P}/notifications`, { params: { query } }));
        return { items: data, meta: { page: meta.page, limit: meta.limit, total: meta.total, totalPages: meta.totalPages }, unread: meta.unread };
      },
      async unreadCount() {
        return (await unwrap(client.GET(`${P}/notifications/unread-count`))).unread;
      },
      async markRead(id) {
        await unwrap(client.POST(`${P}/notifications/{id}/read`, { params: { path: { id } } }));
      },
      async markAllRead() {
        await unwrap(client.POST(`${P}/notifications/read-all`));
      },
    },
    reviews: {
      mine: (page, limit) => unwrapPage(client.GET(`${P}/reviews`, { params: { query: { page, limit } } })),
      async forProduct(idOrSlug) {
        try {
          return await unwrap(client.GET(`${P}/products/{idOrSlug}/reviews/me`, { params: { path: { idOrSlug } } }));
        } catch (error) {
          if (isNotFound(error)) return null;
          throw error;
        }
      },
      save: (idOrSlug, body) => unwrap(client.PUT(`${P}/products/{idOrSlug}/reviews/me`, { params: { path: { idOrSlug } }, body })),
    },
    search: {
      suggestions: (q) => unwrap(client.GET(`${P}/search/suggestions`, { params: { query: { q } } })),
      popular: () => unwrap(client.GET(`${P}/search/popular`)),
      recent: () => unwrap(client.GET(`${P}/search/recent`)),
      async removeRecent(id) {
        await unwrap(client.DELETE(`${P}/search/recent/{id}`, { params: { path: { id } } }));
      },
      async clearRecent() {
        await unwrap(client.DELETE(`${P}/search/recent`));
      },
      async record(q) {
        await unwrap(client.GET(`${P}/search`, { params: { query: { q, limit: 1 } } }));
      },
    },
  };
}
