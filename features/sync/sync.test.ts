import { test } from "node:test";
import assert from "node:assert/strict";
import { SyncClient } from "./client";
import { DemoHub, type HubLink } from "./hub";
import { applyChanges, runMutation, type Actor, type Mutation, type SyncEvent } from "./model";
import { seedWorld } from "./seed";

const NOW = Date.parse("2026-11-26T04:30:00Z"); // 10:00 am in India
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const counter: Actor = { role: "owner", shopId: "s_sai", device: "counter-computer" };
const customer: Actor = { role: "customer", shopId: null, device: "customer-phone" };
const otherOwner: Actor = { role: "owner", shopId: "s_glow", device: "glow-phone" };

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));
async function settle() {
  for (let i = 0; i < 12; i++) await tick();
}

/** A link straight to a hub, with a switch to drop the events it sends (a gap on the wire). */
function link(hub: DemoHub, options: { drop?: (event: SyncEvent) => boolean } = {}): HubLink {
  return {
    hello: async () => ({ world: hub.world, seq: hub.seq }),
    pull: async (after) => hub.pull(after),
    push: async (actor, mutations) => hub.push(actor, mutations),
    subscribe: (onEvents, onReset) => hub.subscribe((events) => onEvents(events.filter((e) => !options.drop?.(e))), onReset)
  };
}

function device(hub: DemoHub, actor: Actor, options?: { drop?: (event: SyncEvent) => boolean }) {
  const client = new SyncClient({ link: link(hub, options), actor, latency: () => 0 });
  client.start();
  return client;
}

const newOrder = (world = seedWorld(NOW)) => Object.values(world.orders).find((o) => o.shopId === "s_sai" && o.status === "NEW")!;

test("a change shows on the device at once and is confirmed by the log", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  const phone = device(hub, owner);
  await settle();
  const order = newOrder(hub.world);
  const result = phone.mutate("order.status", { orderId: order.id, status: "ACCEPTED" });
  assert.equal(result.ok, true);
  assert.equal(phone.getSnapshot().world.orders[order.id].status, "ACCEPTED", "optimistic view");
  assert.equal(phone.getSnapshot().pending.length, 1);
  await settle();
  assert.equal(hub.world.orders[order.id].status, "ACCEPTED", "server state");
  assert.equal(phone.getSnapshot().pending.length, 0, "queue drained");
  assert.equal(phone.getSnapshot().cursor, hub.seq);
});

test("the other device sees the change and marks it for a flash", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  const phone = device(hub, owner);
  const pc = device(hub, counter);
  await settle();
  const dosa = Object.values(hub.world.items).find((i) => i.name === "Masala dosa")!;
  phone.mutate("item.available", { itemId: dosa.id, available: false });
  await settle();
  assert.equal(pc.getSnapshot().world.items[dosa.id].available, false);
  assert.ok(pc.getSnapshot().flashes[dosa.id], "remote change flashes");
  assert.equal(phone.getSnapshot().flashes[dosa.id], undefined, "own change does not flash");
});

test("a retried mutation is applied once", () => {
  const hub = new DemoHub(seedWorld(NOW));
  const order = newOrder(hub.world);
  const mutation: Mutation = { id: "retry-1", name: "order.status", args: { orderId: order.id, status: "ACCEPTED" }, at: NOW };
  const first = hub.push(owner, [mutation]);
  const seq = hub.seq;
  const second = hub.push(owner, [mutation]);
  assert.deepEqual(first, second);
  assert.equal(hub.seq, seq, "no second event");
  assert.equal(hub.world.orders[order.id].steps.filter((s) => s.status === "ACCEPTED").length, 1);
});

test("changes made offline wait in the queue and send on reconnect", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  const phone = device(hub, owner);
  await settle();
  phone.setOnline(false);
  const items = Object.values(hub.world.items).filter((i) => i.shopId === "s_sai").slice(0, 2);
  phone.mutate("item.available", { itemId: items[0].id, available: false });
  phone.mutate("item.price", { itemId: items[1].id, price: items[1].price + 500 });
  await settle();
  assert.equal(phone.getSnapshot().pending.length, 2);
  assert.equal(phone.getSnapshot().status, "offline");
  assert.equal(hub.world.items[items[0].id].available, true, "server untouched while offline");
  phone.setOnline(true);
  await settle();
  assert.equal(hub.world.items[items[0].id].available, false);
  assert.equal(hub.world.items[items[1].id].price, items[1].price + 500);
  assert.equal(phone.getSnapshot().pending.length, 0);
  assert.equal(phone.getSnapshot().status, "live");
});

test("a missed event is noticed by its sequence number and pulled", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  let dropNext = true;
  const pc = device(hub, counter, { drop: () => (dropNext ? ((dropNext = false), true) : false) });
  const phone = device(hub, owner);
  await settle();
  dropNext = true;
  const [a, b] = Object.values(hub.world.items).filter((i) => i.shopId === "s_sai");
  phone.mutate("item.available", { itemId: a.id, available: false });
  await settle();
  phone.mutate("item.available", { itemId: b.id, available: false });
  await settle();
  assert.equal(pc.getSnapshot().world.items[a.id].available, false, "dropped event recovered");
  assert.equal(pc.getSnapshot().cursor, hub.seq);
});

test("when two devices disagree, the log decides and the loser is told", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  const phone = device(hub, owner);
  const pc = device(hub, counter);
  await settle();
  const order = newOrder(hub.world);
  phone.setOnline(false);
  phone.mutate("order.status", { orderId: order.id, status: "ACCEPTED" });
  pc.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: "Out of batter" });
  await settle();
  phone.setOnline(true);
  await settle();
  assert.equal(hub.world.orders[order.id].status, "CANCELLED");
  assert.equal(phone.getSnapshot().world.orders[order.id].status, "CANCELLED", "phone rolled back");
  assert.equal(phone.getSnapshot().pending.length, 0);
  assert.match(phone.getSnapshot().notices.at(-1)?.text ?? "", /cancelled/i);
});

test("prices come from the shop's list, not from the device", () => {
  const world = seedWorld(NOW);
  const idli = Object.values(world.items).find((i) => i.name === "Idli (2)")!;
  const draft = runMutation(
    world,
    {
      id: "m1",
      name: "order.place",
      args: { shopId: "s_sai", customer: { name: "Asha", phone: "9876543210", updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: idli.id, qty: 3 }], method: "UPI" },
      at: NOW
    },
    customer,
    NOW
  );
  const next = applyChanges(world, draft.changes);
  const order = next.orders["o_m1"];
  assert.equal(order.subtotal, idli.price * 3);
  assert.equal(order.gst, Math.round((order.subtotal * 500) / 10000));
  assert.equal(order.total, order.subtotal + order.gst);
});

test("rules: customers cannot run the counter and shops cannot touch each other", () => {
  const world = seedWorld(NOW);
  const order = newOrder(world);
  const accept: Mutation = { id: "m2", name: "order.status", args: { orderId: order.id, status: "ACCEPTED" }, at: NOW };
  assert.throws(() => runMutation(world, accept, customer, NOW), /owner/);
  assert.throws(() => runMutation(world, accept, otherOwner, NOW), /owner/);
  const soldOut = Object.values(world.items).find((i) => i.shopId === "s_sai" && !i.available)!;
  assert.throws(
    () =>
      runMutation(
        world,
        { id: "m3", name: "order.place", args: { shopId: "s_sai", customer: { name: "Asha", phone: "9876543210", updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: soldOut.id, qty: 1 }], method: "UPI" }, at: NOW },
        customer,
        NOW
      ),
    /sold out/
  );
  assert.throws(
    () => runMutation(world, { id: "m4", name: "shop.review", args: { shopId: "s_lakshmi", decision: "APPROVED" }, at: NOW }, owner, NOW),
    /VyapaarMate team/
  );
});

test("a WhatsApp update is queued only for customers who agreed to updates", () => {
  const world = seedWorld(NOW);
  const order = newOrder(world);
  const agreed = world.customers[order.customerId].updates;
  const draft = runMutation(world, { id: "m5", name: "order.status", args: { orderId: order.id, status: "ACCEPTED" }, at: NOW }, owner, NOW);
  assert.equal(draft.changes.some((c) => c.table === "messages"), agreed);
  const quiet = { ...world, customers: { ...world.customers, [order.customerId]: { ...world.customers[order.customerId], updates: false } } };
  const silent = runMutation(quiet, { id: "m6", name: "order.status", args: { orderId: order.id, status: "ACCEPTED" }, at: NOW }, owner, NOW);
  assert.equal(silent.changes.some((c) => c.table === "messages"), false);
});
