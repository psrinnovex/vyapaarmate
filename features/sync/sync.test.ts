import { test } from "node:test";
import assert from "node:assert/strict";
import { SyncClient } from "./client";
import { DemoHub, type HubLink } from "./hub";
import { applyChanges, istDay, runMutation, type Actor, type Mutation, type SyncEvent } from "./model";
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

// ---------- Counter bills (walk-ins) ----------

/** Today's next counter token at Sai Tiffins, as the rules work it out. */
const nextToken = (world: ReturnType<typeof seedWorld>) =>
  Math.max(100, ...Object.values(world.orders).filter((o) => o.shopId === "s_sai" && istDay(o.createdAt) === istDay(NOW)).map((o) => o.token)) + 1;

const counterBill = (id: string, args: Partial<import("./model").CounterBillArgs> & { lines: { itemId: string; qty: number }[] }): Mutation => ({
  id,
  name: "order.counter",
  args: { shopId: "s_sai", type: "PICKUP", method: "CASH", done: true, ...args },
  at: NOW
});

test("a paid walk-in bill is done at once, with its payment and the stock it took", () => {
  const world = seedWorld(NOW);
  const idli = Object.values(world.items).find((i) => i.name === "Idli (2)")!;
  const tracked = { ...world, items: { ...world.items, [idli.id]: { ...idli, stock: 5 } } };
  const draft = runMutation(tracked, counterBill("cb1", { lines: [{ itemId: idli.id, qty: 2 }] }), counter, NOW);
  assert.equal(draft.kind, "order.billed");
  const next = applyChanges(tracked, draft.changes);
  const order = next.orders["o_cb1"];
  assert.equal(order.status, "DELIVERED");
  assert.equal(order.pay, "COMPLETED");
  assert.equal(order.customer, "Walk-in");
  assert.equal(order.phone, "");
  assert.equal(order.total, order.subtotal + order.gst);
  assert.equal(next.payments["p_cb1"].amount, order.total);
  assert.equal(next.payments["p_cb1"].method, "CASH");
  assert.equal(next.items[idli.id].stock, 3);
  assert.equal(Object.keys(next.customers).length, Object.keys(world.customers).length, "no customer row without a phone");
  assert.equal(draft.changes.some((c) => c.table === "messages"), false);
  assert.equal(order.token, nextToken(world));
});

test("a bill to collect later waits on the counter and is paid like any order", () => {
  const world = seedWorld(NOW);
  const dosa = Object.values(world.items).find((i) => i.name === "Masala dosa")!;
  const draft = runMutation(world, counterBill("cb2", { lines: [{ itemId: dosa.id, qty: 1 }], method: null, done: false, type: "DINE_IN", discount: 500, customer: { name: "Ravi", phone: "9876500011", updates: true } }), counter, NOW);
  let next = applyChanges(world, draft.changes);
  const order = next.orders["o_cb2"];
  assert.equal(order.status, "ACCEPTED");
  assert.equal(order.pay, "PENDING");
  assert.equal(order.discount, 500);
  assert.equal(order.gst, Math.round(((dosa.price - 500) * 500) / 10000));
  const regular = next.customers[order.customerId];
  assert.equal(regular.phone, "9876500011");
  assert.equal(regular.spent, 0, "spent counts once the order is done");
  assert.equal(draft.changes.some((c) => c.table === "messages"), true, "the bill goes on WhatsApp when asked");
  next = applyChanges(next, runMutation(next, { id: "cb3", name: "payment.record", args: { orderId: order.id, method: "UPI" }, at: NOW }, counter, NOW).changes);
  next = applyChanges(next, runMutation(next, { id: "cb4", name: "order.status", args: { orderId: order.id, status: "DELIVERED" }, at: NOW }, counter, NOW).changes);
  assert.equal(next.orders[order.id].pay, "COMPLETED");
  assert.equal(next.customers[order.customerId].spent, order.total);
});

test("counter bills: only the shop's people, a fair discount and a real number", () => {
  const world = seedWorld(NOW);
  const idli = Object.values(world.items).find((i) => i.name === "Idli (2)")!;
  assert.throws(() => runMutation(world, counterBill("cb5", { lines: [{ itemId: idli.id, qty: 1 }] }), customer, NOW), /owner/);
  assert.throws(() => runMutation(world, counterBill("cb6", { lines: [{ itemId: idli.id, qty: 1 }] }), otherOwner, NOW), /owner/);
  assert.throws(() => runMutation(world, counterBill("cb7", { lines: [{ itemId: idli.id, qty: 1 }], discount: idli.price + 100 }), counter, NOW), /discount/);
  assert.throws(() => runMutation(world, counterBill("cb8", { lines: [{ itemId: idli.id, qty: 1 }], customer: { name: "A", phone: "12345", updates: false } }), counter, NOW), /10-digit/);
  assert.throws(() => runMutation(world, counterBill("cb9", { lines: [] }), counter, NOW), /items/);
  const glowItem = Object.values(world.items).find((i) => i.shopId === "s_glow")!;
  assert.throws(() => runMutation(world, counterBill("cb10", { lines: [{ itemId: glowItem.id, qty: 1 }] }), counter, NOW), /no longer on your list/);
});

test("a counter bill takes the next token of the day and does not ring as a new order", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  const pc = device(hub, counter);
  await settle();
  const idli = Object.values(hub.world.items).find((i) => i.name === "Idli (2)")!;
  const result = pc.mutate("order.counter", { shopId: "s_sai", lines: [{ itemId: idli.id, qty: 1 }], type: "PICKUP", method: "UPI", done: true });
  assert.equal(result.ok, true);
  await settle();
  const order = hub.world.orders[`o_${result.ok ? result.id : ""}`];
  assert.ok(order, "confirmed by the log");
  assert.equal(order.pay, "COMPLETED");
  // The hub runs at the real time, so compare with the other orders of that day.
  const sameDay = Object.values(hub.world.orders).filter((o) => o.shopId === "s_sai" && o.id !== order.id && istDay(o.createdAt) === istDay(order.createdAt));
  assert.equal(order.token, Math.max(100, ...sameDay.map((o) => o.token)) + 1);
  const event = (hub.pull(0) ?? []).find((e) => e.mutationId === (result.ok ? result.id : ""));
  assert.equal(event?.kind, "order.billed");
});

// ---------- Support tickets ----------

test("a business asks support, the team replies, the business answers: all on one ticket", () => {
  const world = seedWorld(NOW);
  const admin: Actor = { role: "admin", shopId: null, device: "admin-web" };
  const asked = runMutation(world, { id: "tk1", name: "ticket.ask", args: { shopId: "s_sai", subject: "UPI not showing", detail: "Payments are not marked", device: "web, version abc" }, at: NOW }, owner, NOW);
  assert.equal(asked.kind, "ticket.asked");
  let next = applyChanges(world, asked.changes);
  const ticket = next.tickets["tk_tk1"];
  assert.equal(ticket.priority, "HIGH");
  assert.equal(ticket.thread?.length, 1);
  assert.equal(ticket.device, "web, version abc");
  const reply = runMutation(next, { id: "tk2", name: "ticket.reply", args: { ticketId: ticket.id, text: "Open Money and tap Check" }, at: NOW }, admin, NOW);
  assert.match(reply.summary, /^Support replied/);
  next = applyChanges(next, reply.changes);
  assert.equal(next.tickets[ticket.id].status, "WAITING");
  assert.equal(next.tickets[ticket.id].thread?.at(-1)?.by, "team");
  next = applyChanges(next, runMutation(next, { id: "tk3", name: "ticket.reply", args: { ticketId: ticket.id, text: "Done, thank you" }, at: NOW }, counter, NOW).changes);
  assert.equal(next.tickets[ticket.id].status, "OPEN");
  assert.equal(next.tickets[ticket.id].thread?.length, 3);
  assert.throws(() => runMutation(next, { id: "tk4", name: "ticket.reply", args: { ticketId: ticket.id, text: "hi" }, at: NOW }, otherOwner, NOW), /Only the team/);
  assert.throws(() => runMutation(next, { id: "tk5", name: "ticket.ask", args: { shopId: "s_sai", subject: "Hi", detail: "" }, at: NOW }, otherOwner, NOW), /owner/);
});

test("a customer says they paid by UPI; the shop checks, says not yet, then confirms with the same reference", () => {
  const world = seedWorld(NOW);
  const order = Object.values(world.orders).find((o) => o.shopId === "s_sai" && o.pay === "PENDING" && o.status !== "CANCELLED")!;
  const payer: Actor = { ...customer, phone: order.phone };
  assert.throws(() => runMutation(world, { id: "pc0", name: "payment.claim", args: { orderId: order.id, ref: "12345" }, at: NOW }, payer, NOW), /12-digit/);
  assert.throws(() => runMutation(world, { id: "pc1", name: "payment.claim", args: { orderId: order.id }, at: NOW }, { ...customer, phone: "9000000001" }, NOW), /Only the person/);
  assert.throws(() => runMutation(world, { id: "pc2", name: "payment.claim", args: { orderId: order.id }, at: NOW }, owner, NOW), /customer says/);
  const claimed = runMutation(world, { id: "pc3", name: "payment.claim", args: { orderId: order.id, ref: "4123 4567 8901" }, at: NOW }, payer, NOW);
  assert.equal(claimed.kind, "payment.claimed");
  let next = applyChanges(world, claimed.changes);
  assert.deepEqual(next.orders[order.id].claim, { at: NOW, ref: "412345678901", amount: order.total, open: true, tries: 0 });
  assert.equal(next.orders[order.id].pay, "PENDING", "the customer's word alone never marks it paid");
  const notYet = runMutation(next, { id: "pc4", name: "payment.unconfirmed", args: { orderId: order.id }, at: NOW }, counter, NOW);
  next = applyChanges(next, notYet.changes);
  assert.equal(next.orders[order.id].claim?.open, false);
  assert.equal(next.orders[order.id].claim?.tries, 1);
  assert.throws(() => runMutation(next, { id: "pc5", name: "payment.unconfirmed", args: { orderId: order.id }, at: NOW }, counter, NOW), /Nobody is waiting/);
  next = applyChanges(next, runMutation(next, { id: "pc6", name: "payment.claim", args: { orderId: order.id }, at: NOW + 120_000 }, payer, NOW + 120_000).changes);
  assert.equal(next.orders[order.id].claim?.open, true);
  assert.equal(next.orders[order.id].claim?.ref, "412345678901", "the reference is kept");
  const paid = runMutation(next, { id: "pc7", name: "payment.record", args: { orderId: order.id, method: "UPI", via: "alert" }, at: NOW }, owner, NOW);
  next = applyChanges(next, paid.changes);
  assert.equal(next.orders[order.id].pay, "COMPLETED");
  assert.equal(next.orders[order.id].claim, null);
  const payment = Object.values(next.payments).find((p) => p.orderId === order.id && p.status === "COMPLETED")!;
  assert.equal(payment.ref, "412345678901");
  assert.equal(payment.via, "alert");
  assert.throws(() => runMutation(next, { id: "pc8", name: "payment.claim", args: { orderId: order.id }, at: NOW }, payer, NOW), /already received/);
});
