import { Types } from 'mongoose';
import { migrateReservations } from '../src/migrations/reservations.js';
import { A, C, bootShop, type Customer, type Shop } from './support/shop.js';

describe('stock reservations (e2e)', () => {
  let shop: Shop;
  let alice: Customer;
  let n = 0;
  const key = () => `res-${++n}-${Math.random()}`;

  beforeAll(async () => {
    shop = await bootShop();
    alice = await shop.register('0791111111');
  });
  afterAll(() => shop.close());
  beforeEach(async () => {
    const keys = await shop.redis.keys('rl:*');
    if (keys.length) await shop.redis.del(...keys);
  });

  async function order(quantity: number, stock = 10) {
    const p = await shop.product({ variants: [{ quantity: stock }] });
    const res = await shop.buyNow(alice.token, alice.addressId, key(), p, quantity).expect(201);
    return { p, id: res.body.data.id as string };
  }

  it('confirming reserves: available down, reserved up, one ledger row with before/after and the actor', async () => {
    const { p, id } = await order(3);
    expect(await shop.stock(p.id)).toEqual({ available: 7, reserved: 3 });
    const rows = await shop.movements({ orderId: id });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      type: 'reserve',
      variantId: p.variants[0]!.id,
      quantity: 3,
      availableBefore: 10,
      availableAfter: 7,
      reservedBefore: 0,
      reservedAfter: 3,
      actor: { type: 'customer' },
    });
    const view = (await shop.admin(shop.http().get(`${A}/products/${p.id}`)).expect(200)).body.data.variants[0];
    expect(view).toMatchObject({ quantity: 7, available: 7, reserved: 3 });
    expect((await shop.admin(shop.http().get(`${A}/orders/${id}`)).expect(200)).body.data.items[0].stockReserved).toBe(true);
  });

  it('cancel gives the reservation back; cancel without restock writes it off', async () => {
    const a = await order(2);
    await shop.as(alice.token, shop.http().post(`${C}/orders/${a.id}/cancel`)).expect(201);
    expect(await shop.stock(a.p.id)).toEqual({ available: 10, reserved: 0 });
    expect((await shop.movements({ orderId: a.id })).map((m) => m.type)).toEqual(['reserve', 'release']);

    const b = await order(2);
    const itemId = (await shop.admin(shop.http().get(`${A}/orders/${b.id}`)).expect(200)).body.data.items[0].id;
    await shop.transition(b.id, 'REJECTED', { reason: 'damaged', restockItems: { [itemId]: false } }).expect(201);
    expect(await shop.stock(b.p.id)).toEqual({ available: 8, reserved: 0 });
    expect((await shop.movements({ orderId: b.id })).map((m) => m.type)).toEqual(['reserve', 'writeoff']);
  });

  it('delivered consumes the reservation; a return restocks to available only when chosen', async () => {
    const a = await order(2);
    await shop.advance(a.id, 'DELIVERED');
    expect(await shop.stock(a.p.id)).toEqual({ available: 8, reserved: 0 });
    await shop.transition(a.id, 'RETURNED', { restock: true }).expect(201);
    expect(await shop.stock(a.p.id)).toEqual({ available: 10, reserved: 0 });
    expect((await shop.movements({ orderId: a.id })).map((m) => m.type)).toEqual(['reserve', 'consume', 'restock']);

    const b = await order(2);
    await shop.advance(b.id, 'DELIVERED');
    await shop.transition(b.id, 'RETURNED').expect(201);
    expect(await shop.stock(b.p.id)).toEqual({ available: 8, reserved: 0 });
  });

  it('a failed delivery stays reserved until the return; the return restocks or writes off', async () => {
    const a = await order(2);
    await shop.advance(a.id, 'DELIVERY_FAILED');
    expect(await shop.stock(a.p.id)).toEqual({ available: 8, reserved: 2 });
    await shop.transition(a.id, 'RETURNED', { restock: true }).expect(201);
    expect(await shop.stock(a.p.id)).toEqual({ available: 10, reserved: 0 });

    const b = await order(2);
    await shop.advance(b.id, 'DELIVERY_FAILED');
    await shop.transition(b.id, 'RETURNED').expect(201);
    expect(await shop.stock(b.p.id)).toEqual({ available: 8, reserved: 0 });
  });

  it('switching supplier moves the reservation to the new variant, and a correction moves it back', async () => {
    const a = await order(2);
    const replacement = await shop.product({ variants: [{ quantity: 4 }] });
    await shop.advance(a.id, 'SUPPLIER_ASSIGNED');
    const itemId = (await shop.admin(shop.http().get(`${A}/orders/${a.id}`)).expect(200)).body.data.items[0].id;
    await shop.admin(shop.http().post(`${A}/orders/${a.id}/switch-supplier`)).send({ items: [{ itemId, productId: replacement.id, variantId: replacement.variants[0]!.id }] }).expect(201);
    expect(await shop.stock(a.p.id)).toEqual({ available: 10, reserved: 0 });
    expect(await shop.stock(replacement.id)).toEqual({ available: 2, reserved: 2 });
    await shop.admin(shop.http().post(`${A}/orders/${a.id}/correct-status`)).send({ reason: 'wrong product' }).expect(201);
    expect(await shop.stock(a.p.id)).toEqual({ available: 8, reserved: 2 });
    expect(await shop.stock(replacement.id)).toEqual({ available: 4, reserved: 0 });
    expect((await shop.movements({ orderId: a.id })).map((m) => m.type)).toEqual(['reserve', 'release', 'reserve', 'correction', 'correction']);
  });

  it('a correction of the delivered step puts the reservation back', async () => {
    const a = await order(2);
    await shop.advance(a.id, 'DELIVERED');
    await shop.admin(shop.http().post(`${A}/orders/${a.id}/correct-status`)).send({ reason: 'not delivered' }).expect(201);
    expect(await shop.stock(a.p.id)).toEqual({ available: 8, reserved: 2 });
  });

  it('the admin edits available only, and every edit is in the ledger', async () => {
    const { p } = await order(2);
    const variant = p.variants[0]!.id;
    const edited = await shop.admin(shop.http().patch(`${A}/products/${p.id}/variants/${variant}`)).send({ available: 20 }).expect(200);
    expect(edited.body.data.variants[0]).toMatchObject({ available: 20, quantity: 20, reserved: 2 });
    await shop.admin(shop.http().patch(`${A}/products/${p.id}/variants/${variant}`)).send({ reserved: 0 }).expect(422);
    expect(await shop.stock(p.id)).toEqual({ available: 20, reserved: 2 });
    const rows = await shop.movements({ variantId: variant, type: 'admin_adjust' });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ availableBefore: 8, availableAfter: 20, availableDelta: 12, reservedAfter: 2, actor: { type: 'admin' } });
    await shop.admin(shop.http().delete(`${A}/products/${p.id}/variants/${variant}`)).expect(409);
  });

  it('the storefront sells from available: a fully reserved variant is out of stock', async () => {
    const { p } = await order(5, 5);
    const detail = await shop.http().get(`${C}/products/${p.slug}`).expect(200);
    expect(detail.body.data.variants[0].inStock).toBe(false);
    const again = await shop.buyNow(alice.token, alice.addressId, key(), p, 1);
    expect(again.status).toBe(409);
  });

  it('the migration flags legacy items, recomputes reserved and changes nothing when run again', async () => {
    const { p, id } = await order(2);
    const delivered = await order(1);
    await shop.advance(delivered.id, 'DELIVERED');
    // Make the data look like it was written before reservations existed.
    await shop.db.collection('products').updateMany({}, { $unset: { 'variants.$[].reserved': '' } });
    await shop.db.collection('orders').updateMany({}, { $unset: { 'items.$[].stockReserved': '' } });
    const first = await migrateReservations(shop.db);
    expect(first.orderItemsFlagged).toBeGreaterThanOrEqual(2);
    expect(await shop.stock(p.id)).toEqual({ available: 8, reserved: 2 });
    expect(await shop.stock(delivered.p.id)).toEqual({ available: 9, reserved: 0 });
    const item = (await shop.db.collection('orders').findOne({ _id: new Types.ObjectId(id) }))!.items[0];
    expect(item.stockReserved).toBe(true);
    expect(await migrateReservations(shop.db)).toEqual({ variantsInitialised: 0, orderItemsFlagged: 0, variantsRecomputed: 0 });
  });

  it('admin lists the stock ledger, newest first, filtered and paginated; customers cannot', async () => {
    const { p, id } = await order(2);
    const byOrder = await shop.admin(shop.http().get(`${A}/stock-movements`).query({ orderId: id })).expect(200);
    expect(byOrder.body.data).toHaveLength(1);
    expect(byOrder.body.data[0]).toMatchObject({ type: 'reserve', variantId: p.variants[0]!.id, orderId: id, quantity: 2, availableBefore: 10, availableAfter: 8, reservedAfter: 2, actor: { type: 'customer' }, reason: null });
    expect(byOrder.body.meta.total).toBe(1);
    await shop.admin(shop.http().patch(`${A}/products/${p.id}/variants/${p.variants[0]!.id}`)).send({ available: 20 }).expect(200);
    const byVariant = await shop.admin(shop.http().get(`${A}/stock-movements`).query({ variantId: p.variants[0]!.id, limit: 1 })).expect(200);
    expect(byVariant.body.data.map((m: { type: string }) => m.type)).toEqual(['admin_adjust']);
    expect(byVariant.body.meta).toMatchObject({ total: 2, totalPages: 2 });
    const typed = await shop.admin(shop.http().get(`${A}/stock-movements`).query({ productId: p.id, type: 'reserve' })).expect(200);
    expect(typed.body.data).toHaveLength(1);
    await shop.admin(shop.http().get(`${A}/stock-movements`).query({ type: 'nope' })).expect(422);
    await shop.admin(shop.http().get(`${A}/stock-movements`).query({ orderId: 'x' })).expect(422);
    await shop.http().get(`${A}/stock-movements`).expect(401);
    await shop.as(alice.token, shop.http().get(`${A}/stock-movements`)).expect(401);
  });
});
