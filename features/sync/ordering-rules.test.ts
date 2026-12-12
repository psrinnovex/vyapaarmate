import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChanges, runMutation, type Actor, type Mutation, type MutationArgs, type MutationName, type Order, type World } from "./model";
import { seedWorld } from "./seed";
import { dayHours } from "../hours";

// 26 Nov 2026, 10:00 am in India (a Thursday)
const NOW = Date.parse("2026-11-26T04:30:00Z");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const customer: Actor = { role: "customer", shopId: null, device: "customer-phone" };
let n = 0;
function run<N extends MutationName>(world: World, actor: Actor, name: N, args: MutationArgs[N]): World {
  const m = { id: `r${++n}`, name, args, at: NOW } as Mutation;
  return applyChanges(world, runMutation(world, m, actor, NOW).changes);
}
const item = (world: World) => Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
const order = (world: World, extra: Partial<MutationArgs["order.place"]> = {}) =>
  run(world, customer, "order.place", {
    shopId: "s_sai",
    customer: { name: "Asha", phone: "9876543210", updates: true, offers: false },
    type: "PICKUP",
    lines: [{ itemId: item(world).id, qty: 1 }],
    method: "UPI",
    ...extra
  });
const last = (world: World) => Object.values(world.orders).sort((a, b) => a.createdAt - b.createdAt).at(-1) as Order;

test("ordering rules the owner saves are the rules customers order under", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { dineIn: false, laterToday: false } });
  assert.throws(() => order(world, { type: "DINE_IN" }), /eat here/i);
  assert.throws(() => order(world, { slot: NOW + 60 * 60_000 }), /later/i);
  world = order(world);
  assert.equal(last(world).status, "NEW");

  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { pickup: false, dineIn: true } });
  assert.throws(() => order(world), /pickup/i);
  world = order(world, { type: "DINE_IN" });
  assert.equal(last(world).type, "DINE_IN");
});

test("an order is accepted by itself when the owner turns that on", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { autoAccept: true } });
  world = order(world);
  const o = last(world);
  assert.equal(o.status, "ACCEPTED");
  assert.deepEqual(o.steps.map((s) => s.status), ["NEW", "ACCEPTED"]);
  assert.ok(Object.values(world.messages).some((m) => m.orderId === o.id && /ready in about/.test(m.text)));
});

test("holidays and Sunday hours are kept on the shop", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { hours: "6:30 am to 10:30 pm", hoursSun: "Closed", holidays: ["2026-11-26"] } });
  assert.throws(() => order(world), /closed today/i);
  const shop = world.shops.s_sai;
  assert.equal(dayHours(shop, NOW), "");
  assert.equal(dayHours(shop, Date.parse("2026-11-27T04:30:00Z")), "6:30 am to 10:30 pm");
  // 29 Nov 2026 is a Sunday
  assert.equal(dayHours(shop, Date.parse("2026-11-29T04:30:00Z")), "");
  assert.equal(dayHours({ ...shop, hoursSun: "7:00 am to 12:00 pm" }, Date.parse("2026-11-29T04:30:00Z")), "7:00 am to 12:00 pm");
  assert.equal(dayHours({ ...shop, hoursSun: undefined }, Date.parse("2026-11-29T04:30:00Z")), "6:30 am to 10:30 pm");
});

test("a shop keeps at least one way for customers to order", () => {
  let world = seedWorld(NOW);
  world = run(world, owner, "shop.update", { shopId: "s_sai", patch: { pickup: false } });
  assert.throws(() => run(world, owner, "shop.update", { shopId: "s_sai", patch: { dineIn: false } }), /Keep pickup or eat here on/);
});
