import type { Connection } from 'mongoose';

/** Statuses in which an order's items no longer sit in a variant's reserved count. */
const NOT_RESERVED = ['DELIVERED', 'REFUNDED', 'RETURNED', 'CANCELLED', 'REJECTED'];

export interface ReservationMigrationResult {
  variantsInitialised: number;
  orderItemsFlagged: number;
  variantsRecomputed: number;
}

/**
 * Brings data created before stock reservations up to date, and repairs drift afterwards. Safe to run
 * any number of times (and while the API is stopped; run it before starting the new version):
 * 1. every variant gets a `reserved` field (0 when missing);
 * 2. every order item without `stockReserved` gets `stockHeld` AND an order status that still holds the
 *    reservation (before delivery, or delivery failed);
 * 3. every variant's `reserved` is set to the sum of the reserved items that fulfil it.
 * `quantity` (the available count) is never touched: legacy stock was already net of held orders.
 */
export async function migrateReservations(db: Connection): Promise<ReservationMigrationResult> {
  const products = db.collection('products');
  const orders = db.collection('orders');

  const init = await products.updateMany(
    { 'variants.reserved': { $exists: false } },
    { $set: { 'variants.$[v].reserved': 0 } },
    { arrayFilters: [{ 'v.reserved': { $exists: false } }] },
  );

  let orderItemsFlagged = 0;
  const legacy = orders.find({ 'items.stockReserved': { $exists: false } }, { projection: { status: 1, items: 1 } });
  for await (const order of legacy) {
    const holds = !NOT_RESERVED.includes(order.status as string);
    const items = (order.items as { stockHeld?: boolean; stockReserved?: boolean }[]).map((item) => {
      if (item.stockReserved !== undefined) return item;
      orderItemsFlagged += 1;
      return { ...item, stockReserved: item.stockHeld === true && holds };
    });
    await orders.updateOne({ _id: order._id }, { $set: { items } });
  }

  const sums = await orders
    .aggregate<{ _id: { productId: string; variantId: string }; quantity: number }>([
      { $unwind: '$items' },
      { $match: { 'items.stockReserved': true } },
      { $group: { _id: { productId: '$items.fulfillProductId', variantId: '$items.fulfillVariantId' }, quantity: { $sum: '$items.quantity' } } },
    ])
    .toArray();
  const wanted = new Map(sums.map((s) => [s._id.variantId, s.quantity]));

  let variantsRecomputed = 0;
  for await (const product of products.find({}, { projection: { variants: 1 } })) {
    const variants = product.variants as { _id: { toString(): string }; reserved?: number }[];
    const changed = variants.some((v) => (v.reserved ?? 0) !== (wanted.get(v._id.toString()) ?? 0));
    if (!changed) continue;
    await products.updateOne(
      { _id: product._id },
      { $set: { variants: variants.map((v) => ({ ...v, reserved: wanted.get(v._id.toString()) ?? 0 })) } },
    );
    variantsRecomputed += 1;
  }
  return { variantsInitialised: init.modifiedCount, orderItemsFlagged, variantsRecomputed };
}
