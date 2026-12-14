import { test } from "node:test";
import assert from "node:assert/strict";
import { publicShop } from "../../server/sync/visibility";
import { applyChanges, billKind, counterSums, fyOf, gstRateOf, nextNumber, runMutation, type Actor, type Mutation, type MutationArgs, type MutationName, type Order, type World } from "./model";
import { seedWorld } from "./seed";

const NOW = Date.parse("2026-12-14T06:30:00Z");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
let n = 0;
function run<N extends MutationName>(world: World, actor: Actor, name: N, args: MutationArgs[N], at = NOW): World {
  const m = { id: `b${++n}`, name, args, at } as Mutation;
  return applyChanges(world, runMutation(world, m, actor, at).changes);
}
const newest = (world: World): Order => Object.values(world.orders).filter((o) => o.shopId === "s_sai").sort((a, b) => b.createdAt - a.createdAt || (b.billNo ?? "").localeCompare(a.billNo ?? "", "en", { numeric: true }))[0];

test("the financial year runs April to March in India", () => {
  assert.equal(fyOf(Date.parse("2026-04-01T00:00:00+05:30")), "26-27");
  assert.equal(fyOf(Date.parse("2026-03-31T23:59:00+05:30")), "25-26");
  assert.equal(fyOf(Date.parse("2027-03-31T18:00:00Z")), "26-27"); // 1 April 2027 in IST is 27-28
  assert.equal(fyOf(Date.parse("2027-03-31T18:31:00Z")), "27-28");
});

test("bill numbers follow one another and start again each April", () => {
  assert.deepEqual(nextNumber(undefined, NOW), { seq: { fy: "26-27", n: 1 }, no: "26-27/1" });
  assert.deepEqual(nextNumber({ fy: "26-27", n: 41 }, NOW), { seq: { fy: "26-27", n: 42 }, no: "26-27/42" });
  assert.equal(nextNumber({ fy: "25-26", n: 900 }, NOW).no, "26-27/1");
  assert.equal(nextNumber({ fy: "26-27", n: 2 }, NOW, "CN").no, "CN26-27/3");
});

test("every bill gets the next number of the shop's series, kept private to the business", () => {
  let world = seedWorld(NOW);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available)!;
  const bill = (w: World) => run(w, owner, "order.counter", { shopId: "s_sai", lines: [{ itemId: item.id, qty: 1 }], customer: null, type: "PICKUP", method: "CASH", done: true });
  world = bill(world);
  const first = newest(world);
  assert.equal(first.billNo, "26-27/1");
  world = bill(world);
  assert.equal(newest(world).billNo, "26-27/2");
  assert.deepEqual(world.shops.s_sai.billSeq, { fy: "26-27", n: 2 });
  assert.equal(publicShop(world.shops.s_sai as unknown as Record<string, unknown>).billSeq, undefined);
});

test("GST is charged only by a shop with a GSTIN, and the bill says what it is", () => {
  const world = seedWorld(NOW);
  const sai = world.shops.s_sai;
  assert.ok(sai.gstin && sai.gstBps > 0);
  assert.equal(gstRateOf(sai), sai.gstBps);
  assert.equal(gstRateOf({ ...sai, gstin: "" }), 0);
  assert.equal(billKind(sai, { gst: 500 }), "Tax invoice");
  assert.equal(billKind(sai, { gst: 0 }), "Bill of supply");
  assert.equal(billKind({ gstin: "" }, { gst: 0 }), "Bill");

  // A shop whose GSTIN was taken off charges no GST, even with a rate left on it.
  let unregistered: World = { ...world, shops: { ...world.shops, s_sai: { ...sai, gstin: "" } } };
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available)!;
  unregistered = run(unregistered, owner, "order.counter", { shopId: "s_sai", lines: [{ itemId: item.id, qty: 2 }], customer: null, type: "PICKUP", method: "CASH", done: true });
  const order = newest(unregistered);
  assert.equal(order.gst, 0);
  assert.equal(order.gstBps, 0);
  assert.equal(order.total, item.price * 2);
});

test("a paid bill that is cancelled gets a credit note number of its own", () => {
  let world = seedWorld(NOW);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available)!;
  world = run(world, owner, "order.counter", { shopId: "s_sai", lines: [{ itemId: item.id, qty: 1 }], customer: null, type: "PICKUP", method: "UPI", done: false });
  const paid = newest(world);
  assert.equal(paid.pay, "COMPLETED");
  world = run(world, owner, "order.status", { orderId: paid.id, status: "CANCELLED", reason: "Customer changed their mind" });
  assert.equal(world.orders[paid.id].pay, "REFUNDED");
  assert.equal(world.orders[paid.id].creditNo, "CN26-27/1");
  assert.deepEqual(world.shops.s_sai.creditSeq, { fy: "26-27", n: 1 });
});

test("the owner sets the GST rate bills charge, and a composition dealer charges none", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { gstBps: 0 } });
  assert.equal(world.shops.s_sai.gstBps, 0);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available)!;
  world = run(world, owner, "order.counter", { shopId: "s_sai", lines: [{ itemId: item.id, qty: 1 }], customer: null, type: "PICKUP", method: "CASH", done: true });
  const bill = newest(world);
  assert.equal(bill.gst, 0);
  assert.equal(billKind(world.shops.s_sai, bill), world.shops.s_sai.gstin ? "Bill of supply" : "Bill");
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { gstBps: 1800 } });
  assert.equal(world.shops.s_sai.gstBps, 1800);
  assert.throws(() => run(world, owner, "shop.update", { shopId: "s_sai", patch: { gstBps: 1200 } }), /0, 5 or 18%/);
});

test("the counter screen charges exactly what the saved bill records, with or without a GSTIN", () => {
  const world = seedWorld(NOW);
  const sai = world.shops.s_sai;
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available)!;
  for (const shop of [sai, { ...sai, gstin: "" }]) {
    const w: World = { ...world, shops: { ...world.shops, s_sai: shop } };
    const shown = counterSums(shop, w.items, { [item.id]: 3 }, 100);
    const saved = newest(run(w, owner, "order.counter", { shopId: "s_sai", lines: [{ itemId: item.id, qty: 3 }], customer: null, type: "PICKUP", method: "UPI", done: true, discount: 100 }));
    assert.deepEqual([shown.subtotal, shown.discount, shown.gst, shown.total], [saved.subtotal, saved.discount, saved.gst, saved.total]);
  }
  assert.equal(counterSums({ ...sai, gstin: "" }, world.items, { [item.id]: 3 }, 0).gst, 0);
});
