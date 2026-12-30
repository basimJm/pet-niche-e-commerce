import { MongoServerError } from 'mongodb';
import { OrderCheckoutService } from '../src/orders/application/order-checkout.service.js';
import { Outbox } from '../src/shared/application/outbox.js';
import { OutboxPublishers } from '../src/shared/infrastructure/outbox/outbox-dispatcher.js';
import { A, C, bootShop, type Customer, type Shop } from './support/shop.js';

describe('stock races, transactions, outbox recovery and idempotency (e2e)', () => {
  let shop: Shop;
  let alice: Customer;
  let n = 0;
  const key = () => `race-${++n}-${Math.random()}`;

  beforeAll(async () => {
    shop = await bootShop();
    alice = await shop.register('0792000001');
  });
  afterAll(() => shop.close());
  beforeEach(async () => {
    const keys = await shop.redis.keys('rl:*');
    if (keys.length) await shop.redis.del(...keys);
  });
  afterEach(() => vi.restoreAllMocks());

  const orders = () => shop.db.collection('orders');
  const events = (filter: Record<string, unknown> = {}) => shop.db.collection('outbox_events').find(filter).toArray();

  async function invariant(p: { id: string; variants: { id: string }[] }, total: number) {
    const s = await shop.stock(p.id);
    expect(s.available).toBeGreaterThanOrEqual(0);
    expect(s.reserved).toBeGreaterThanOrEqual(0);
    expect(s.available + s.reserved).toBe(total);
    return s;
  }

  describe('races', () => {
    it('two customers, last item: exactly one wins', async () => {
      const bob = await shop.register('0792000002');
      const p = await shop.product({ variants: [{ quantity: 1 }] });
      const res = await Promise.all([shop.buyNow(alice.token, alice.addressId, key(), p), shop.buyNow(bob.token, bob.addressId, key(), p)]);
      expect(res.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
      expect(['INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE']).toContain(res.find((r) => r.status === 409)!.body.error.code);
      expect(await shop.stock(p.id)).toEqual({ available: 0, reserved: 1 });
      expect(await shop.movements({ variantId: p.variants[0]!.id })).toHaveLength(1);
    });

    it('50 concurrent confirmations on 20 units: exactly 20 succeed, nothing oversold', async () => {
      // Straight to the use case: the HTTP order rate limit (per IP) would otherwise cap the burst.
      const checkout = shop.app.get(OrderCheckoutService);
      const owners = (await shop.db.collection('addresses').find({}).limit(5).toArray()).map((a) => ({ customerId: String(a.customerId), addressId: a._id.toString() }));
      const p = await shop.product({ variants: [{ quantity: 20 }] });
      const buyNow = { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 };
      const results = await Promise.allSettled(
        Array.from({ length: 50 }, (_, i) => checkout.confirm(owners[i % owners.length]!.customerId, { addressId: owners[i % owners.length]!.addressId, buyNow }, key())),
      );
      const ok = results.filter((r) => r.status === 'fulfilled').length;
      const refused = results.filter((r) => r.status === 'rejected' && ['INSUFFICIENT_STOCK', 'PRODUCT_UNAVAILABLE'].includes((r.reason as { code?: string }).code ?? '')).length;
      expect(ok).toBe(20);
      expect(ok + refused).toBe(50);
      expect(await invariant(p, 20)).toEqual({ available: 0, reserved: 20 });
      const rows = await shop.movements({ variantId: p.variants[0]!.id });
      expect(rows).toHaveLength(20);
      expect(rows.every((r) => r.type === 'reserve')).toBe(true);
    }, 120_000);

    it('customer cancel racing an admin confirm: one winner, stock consistent with the winner', async () => {
      const p = await shop.product({ variants: [{ quantity: 4 }] });
      const id = (await shop.buyNow(alice.token, alice.addressId, key(), p, 2).expect(201)).body.data.id as string;
      const [cancel, confirm] = await Promise.all([shop.as(alice.token, shop.http().post(`${C}/orders/${id}/cancel`)), shop.transition(id, 'CONFIRMED')]);
      const status = (await orders().findOne({ orderNumber: (await shop.admin(shop.http().get(`${A}/orders/${id}`))).body.data.orderNumber }))!.status;
      if (status === 'CANCELLED') {
        expect(cancel.status).toBe(201);
        expect(await invariant(p, 4)).toEqual({ available: 4, reserved: 0 });
      } else {
        expect(status).toBe('CONFIRMED');
        expect(cancel.status).toBe(409);
        expect(confirm.status).toBe(201);
        expect(await invariant(p, 4)).toEqual({ available: 2, reserved: 2 });
      }
      const rows = await shop.movements({ variantId: p.variants[0]!.id });
      const net = rows.reduce((sum, r) => sum + (r.type === 'reserve' ? r.quantity : r.type === 'release' ? -r.quantity : 0), 0);
      expect(net).toBe((await shop.stock(p.id)).reserved);
    });
  });

  describe('transactions', () => {
    it('a transient transaction error is retried and the order is created exactly once, with all its effects', async () => {
      const p = await shop.product({ variants: [{ quantity: 3 }] });
      const outbox = shop.app.get(Outbox);
      const real = outbox.append.bind(outbox);
      let calls = 0;
      vi.spyOn(outbox, 'append').mockImplementation(async (...args) => {
        if (args[0] === 'order.confirmed' && ++calls === 1) {
          const error = new MongoServerError({ message: 'injected', errorLabels: ['TransientTransactionError'] });
          throw error;
        }
        return real(...args);
      });
      const before = await orders().countDocuments();
      const res = await shop.buyNow(alice.token, alice.addressId, key(), p, 1).expect(201);
      expect(calls).toBe(2);
      expect(await orders().countDocuments()).toBe(before + 1);
      expect(await shop.stock(p.id)).toEqual({ available: 2, reserved: 1 });
      expect(await shop.movements({ orderId: res.body.data.id })).toHaveLength(1);
      expect(await events({ aggregateId: res.body.data.id, type: 'order.confirmed' })).toHaveLength(1);
    });

    it('a permanent failure at the last step rolls everything back: no order, stock, ledger, outbox event or key', async () => {
      const p = await shop.product({ variants: [{ quantity: 3 }] });
      await shop.as(alice.token, shop.http().delete(`${C}/cart`));
      await shop.as(alice.token, shop.http().post(`${C}/cart/items`)).send({ productId: p.id, variantId: p.variants[0]!.id, quantity: 1 }).expect(201);
      const outbox = shop.app.get(Outbox);
      const real = outbox.append.bind(outbox);
      vi.spyOn(outbox, 'append').mockImplementation(async (...args) => {
        if (args[0] === 'order.confirmed') throw new Error('disk full');
        return real(...args);
      });
      const before = await orders().countDocuments();
      const k = key();
      await shop.as(alice.token, shop.http().post(`${C}/orders`)).set('Idempotency-Key', k).send({ addressId: alice.addressId }).expect(500);
      vi.restoreAllMocks();
      expect(await orders().countDocuments()).toBe(before);
      expect(await shop.stock(p.id)).toEqual({ available: 3, reserved: 0 });
      expect(await shop.movements({ variantId: p.variants[0]!.id })).toHaveLength(0);
      expect(await shop.db.collection('idempotency_keys').countDocuments({ key: k })).toBe(0);
      const cart = await shop.as(alice.token, shop.http().get(`${C}/cart`)).expect(200);
      expect(cart.body.data.items).toHaveLength(1);
      // the same key can be used again once the fault is gone
      await shop.as(alice.token, shop.http().post(`${C}/orders`)).set('Idempotency-Key', k).send({ addressId: alice.addressId }).expect(201);
      await shop.as(alice.token, shop.http().delete(`${C}/cart`));
    });
  });

  describe('outbox recovery', () => {
    const outboxEvents = () => shop.db.collection('outbox_events');
    /** An event of a type no publisher handles, so the background dispatcher cannot change its outcome. */
    const insertEvent = async (status: string, statusChangedAt: Date) =>
      (await outboxEvents().insertOne({ type: 'test.unhandled', aggregateId: 'x', payload: {}, status, attempts: 1, nextAttemptAt: new Date(Date.now() + 3_600_000), statusChangedAt, claimToken: null, lastError: null, createdAt: new Date() })).insertedId;

    it('events stay pending while the publisher fails and are delivered after recovery', async () => {
      const publisher = shop.app.get(OutboxPublishers).for('order.confirmed')!;
      const real = publisher.publish.bind(publisher);
      let down = true;
      const spy = vi.spyOn(publisher, 'publish').mockImplementation(async (batch) => {
        if (down) throw new Error('redis down');
        return real(batch);
      });
      const p = await shop.product({ variants: [{ quantity: 3 }] });
      const id = (await shop.buyNow(alice.token, alice.addressId, key(), p).expect(201)).body.data.id as string;
      const current = async () => (await events({ aggregateId: id, type: 'order.confirmed' }))[0] as unknown as { status: string; attempts: number };
      // wait until the dispatcher has tried (and failed) to publish it at least once
      expect(await shop.waitFor(async () => spy.mock.calls.length > 0, 80)).toBe(true);
      expect(['pending', 'dispatching']).toContain((await current()).status);
      down = false;
      expect(await shop.waitFor(async () => ['dispatched', 'processed'].includes((await current()).status), 80)).toBe(true);
    });

    it('an event stuck in dispatching (process died mid-publish) is requeued by the sweeper', async () => {
      const old = new Date(Date.now() - 3_600_000);
      const _id = await insertEvent('dispatching', old);
      // the running dispatcher's sweep must pick it up: its status timestamp moves forward
      expect(await shop.waitFor(async () => ((await outboxEvents().findOne({ _id }))!.statusChangedAt as Date) > old, 80)).toBe(true);
      expect((await outboxEvents().findOne({ _id }))!.status).not.toBe('failed');
      // and the sweep itself, called directly, only touches events older than the cut-off
      const fresh = await insertEvent('dispatching', new Date());
      await shop.app.get(Outbox).requeueStuck(new Date(Date.now() - 3_600_000), new Date(0), new Date());
      expect((await outboxEvents().findOne({ _id: fresh }))!.status).toBe('dispatching');
    });

    it('failed events are listed for the admin and can be retried', async () => {
      const _id = await insertEvent('failed', new Date());
      await outboxEvents().updateOne({ _id }, { $set: { lastError: 'boom' } });
      const id = _id.toString();
      const listed = await shop.admin(shop.http().get(`${A}/outbox/failed`).query({ limit: 100 })).expect(200);
      const found = listed.body.data.find((e: { id: string }) => e.id === id);
      expect(found).toMatchObject({ type: 'test.unhandled', lastError: 'boom', attempts: 1 });
      const retried = await shop.admin(shop.http().post(`${A}/outbox/retry`)).send({ ids: [id] }).expect(201);
      expect(retried.body.data.retried).toBe(1);
      const again = await shop.admin(shop.http().post(`${A}/outbox/retry`)).send({ ids: [id] }).expect(201);
      expect(again.body.data.retried).toBe(0);
    });
  });

  describe('idempotency', () => {
    it('concurrent requests with the same key create one order and all return it', async () => {
      const p = await shop.product({ variants: [{ quantity: 5 }] });
      const k = key();
      const res = await Promise.all(Array.from({ length: 8 }, () => shop.buyNow(alice.token, alice.addressId, k, p)));
      const ids = new Set(res.filter((r) => r.status === 201).map((r) => r.body.data.id));
      expect(res.every((r) => r.status === 201)).toBe(true);
      expect(ids.size).toBe(1);
      expect(await shop.stock(p.id)).toEqual({ available: 4, reserved: 1 });
    });

    it('concurrent same-key duplicates on the last unit return the order, not INSUFFICIENT_STOCK', async () => {
      const p = await shop.product({ variants: [{ quantity: 1 }] });
      const k = key();
      const res = await Promise.all(Array.from({ length: 6 }, () => shop.buyNow(alice.token, alice.addressId, k, p)));
      expect(res.every((r) => r.status === 201)).toBe(true);
      expect(new Set(res.map((r) => r.body.data.id)).size).toBe(1);
      expect(await shop.stock(p.id)).toEqual({ available: 0, reserved: 1 });
    });

    it('same key with another body is rejected, a missing key is refused, keys are per customer', async () => {
      const bob = await shop.register('0792000003');
      const p = await shop.product({ variants: [{ quantity: 5 }] });
      const k = key();
      await shop.buyNow(alice.token, alice.addressId, k, p, 1).expect(201);
      const other = await shop.buyNow(alice.token, alice.addressId, k, p, 2).expect(422);
      expect(other.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
      await shop.as(alice.token, shop.http().post(`${C}/orders`)).send({ addressId: alice.addressId, buyNow: { productId: p.id, variantId: p.variants[0]!.id, quantity: 1 } }).expect(422);
      await shop.buyNow(bob.token, bob.addressId, k, p, 1).expect(201);
    });
  });
});
