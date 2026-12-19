import { test } from "node:test";
import assert from "node:assert/strict";
import { SyncClient } from "./client";
import { DemoHub, type HubLink } from "./hub";
import { applyChanges, istDay, runMutation, type Actor, type Mutation, type Order, type SyncEvent } from "./model";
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

test("a device can wait for the server's answer to one change: saved, or refused with why", async () => {
  const hub = new DemoHub(seedWorld(NOW));
  const phone = device(hub, owner);
  const pc = device(hub, counter);
  await settle();
  const order = newOrder(hub.world);
  const dosa = Object.values(hub.world.items).find((i) => i.name === "Masala dosa")!;
  const saved = phone.mutate("item.available", { itemId: dosa.id, available: false });
  assert.ok(saved.ok);
  assert.deepEqual(await phone.answered(saved.id), { ok: true });
  phone.setOnline(false);
  const lost = phone.mutate("order.status", { orderId: order.id, status: "ACCEPTED" });
  assert.ok(lost.ok);
  const answer = phone.answered(lost.id);
  pc.mutate("order.status", { orderId: order.id, status: "CANCELLED", reason: "Out of batter" });
  await settle();
  phone.setOnline(true);
  const refused = await answer;
  assert.equal(refused.ok, false);
  assert.match(refused.ok ? "" : refused.error, /cancelled/i);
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
  assert.equal(order.total, order.subtotal + order.gst + 500, "items, GST and the ₹5 handling fee");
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

test("Mitra hands a customer's chat to support: the team sees Mitra's own words, replies, and the customer answers", () => {
  const world = seedWorld(NOW);
  const admin: Actor = { role: "admin", shopId: null, device: "admin-web" };
  const order = Object.values(world.orders).find((o) => o.shopId === "s_sai" && o.phone)!;
  const kavya: Actor = { ...customer, phone: order.phone, account: null };
  const asked = runMutation(
    world,
    { id: "h1", name: "ticket.help", args: { asked: ["When do I get my refund", "still not received after a week"], detail: "Paid ₹240 at 12:40", name: "Kavya", orderId: order.id }, at: NOW },
    kavya,
    NOW
  );
  assert.equal(asked.shopId, "platform");
  let next = applyChanges(world, asked.changes);
  const ticket = Object.values(next.tickets).find((t) => t.via === "mitra")!;
  assert.equal(ticket.shopId, null);
  assert.equal(ticket.phone, order.phone);
  assert.equal(ticket.orderId, order.id);
  assert.equal(ticket.reason, "money");
  assert.equal(ticket.priority, "HIGH");
  assert.equal(ticket.subject, "Refund");
  assert.deepEqual(
    ticket.thread?.map((m) => m.by),
    ["customer", "mitra", "customer", "mitra", "customer"]
  );
  assert.match(ticket.thread![1].text, /The shop refunds you/);
  // Support replies; the customer answers and it goes back to the team's queue.
  next = applyChanges(next, runMutation(next, { id: "h2", name: "ticket.reply", args: { ticketId: ticket.id, text: "We have asked the shop to check" }, at: NOW }, admin, NOW).changes);
  assert.equal(next.tickets[ticket.id].status, "WAITING");
  next = applyChanges(next, runMutation(next, { id: "h3", name: "ticket.reply", args: { ticketId: ticket.id, text: "Thank you" }, at: NOW }, kavya, NOW).changes);
  assert.equal(next.tickets[ticket.id].status, "OPEN");
  // Nobody else writes on it: not the shop, not another customer.
  assert.throws(() => runMutation(next, { id: "h4", name: "ticket.reply", args: { ticketId: ticket.id, text: "hi" }, at: NOW }, owner, NOW), /Only the team/);
  assert.throws(() => runMutation(next, { id: "h5", name: "ticket.reply", args: { ticketId: ticket.id, text: "hi" }, at: NOW }, { ...customer, phone: "9000000001", account: null }, NOW), /Only the team/);
  // Someone signed in with email only (no phone) can hand over too, and follows it by their account.
  const emailOnly = runMutation(world, { id: "h6", name: "ticket.help", args: { asked: ["talk to a human"] }, at: NOW }, { ...customer, phone: null, account: "acc_1" }, NOW);
  const byAccount = (emailOnly.changes[0] as { row: { account?: string; phone: string | null; reason?: string } }).row;
  assert.deepEqual([byAccount.account, byAccount.phone, byAccount.reason], ["acc_1", null, "person"]);
});

test("a customer's chat with support: only their own orders, at most 3 open at once, never from a business or signed out", () => {
  let world = seedWorld(NOW);
  const order = Object.values(world.orders).find((o) => o.shopId === "s_sai" && o.phone)!;
  const me: Actor = { ...customer, phone: order.phone, account: null };
  assert.throws(() => runMutation(world, { id: "c1", name: "ticket.help", args: { asked: ["refund"], orderId: order.id }, at: NOW }, { ...customer, phone: "9000000001", account: null }, NOW), /Only the person/);
  assert.throws(() => runMutation(world, { id: "c2", name: "ticket.help", args: { asked: ["refund"] }, at: NOW }, owner, NOW), /for customers/);
  assert.throws(() => runMutation(world, { id: "c3", name: "ticket.help", args: { asked: ["refund"] }, at: NOW }, { ...customer, phone: null, account: null }, NOW), /Sign in/);
  assert.throws(() => runMutation(world, { id: "c4", name: "ticket.help", args: { asked: [] }, at: NOW }, me, NOW), /Write what you need/);
  for (const n of [1, 2, 3]) world = applyChanges(world, runMutation(world, { id: `c${n}x`, name: "ticket.help", args: { asked: [`question ${n}`] }, at: NOW }, me, NOW).changes);
  assert.throws(() => runMutation(world, { id: "c5", name: "ticket.help", args: { asked: ["another"] }, at: NOW }, me, NOW), /3 open chats/);
});

test("an urgent problem written only in the box when sending to a person is urgent too", () => {
  const world = seedWorld(NOW);
  const me = { ...customer, phone: "9000000077", account: null };
  const help = runMutation(world, { id: "u1", name: "ticket.help", args: { asked: [], detail: "my food made me sick" }, at: NOW }, me, NOW);
  const t = (help.changes[0] as { row: import("./model").Ticket }).row;
  assert.deepEqual([t.priority, t.reason, t.subject], ["HIGH", "safety", "Health or safety problem"]);
  const added = runMutation(world, { id: "u2", name: "ticket.help", args: { asked: ["how do refunds work"], detail: "someone called asking for my otp" }, at: NOW }, me, NOW);
  const t2 = (added.changes[0] as { row: import("./model").Ticket }).row;
  assert.deepEqual([t2.priority, t2.reason], ["HIGH", "fraud"]);
  const ask = runMutation(world, { id: "u3", name: "ticket.ask", args: { shopId: "s_sai", subject: "", detail: "a customer is threatening my staff", asked: ["add a staff phone"] }, at: NOW }, owner, NOW);
  const t3 = (ask.changes[0] as { row: import("./model").Ticket }).row;
  assert.deepEqual([t3.priority, t3.reason], ["HIGH", "safety"]);
  const direct = runMutation(world, { id: "u4", name: "ticket.ask", args: { shopId: "s_sai", subject: "A customer is threatening", detail: "a customer is threatening my staff", asked: [] }, at: NOW }, owner, NOW);
  const t4 = (direct.changes[0] as { row: import("./model").Ticket }).row;
  assert.deepEqual([t4.priority, t4.reason, t4.via, t4.subject], ["HIGH", "safety", undefined, "A customer is threatening"]);
  assert.deepEqual(t4.thread?.map((m) => m.text), ["a customer is threatening my staff"]);
});

test("an owner's chat with Mitra handed over keeps Mitra's answers and takes its subject from the problem", () => {
  const world = seedWorld(NOW);
  const draft = runMutation(world, { id: "oa1", name: "ticket.ask", args: { shopId: "s_sai", subject: "", detail: "", asked: ["orders are not ringing", "that didn't help"], device: "web" }, at: NOW }, owner, NOW);
  const ticket = (draft.changes[0] as { row: import("./model").Ticket }).row;
  assert.equal(ticket.via, "mitra");
  assert.equal(ticket.subject, "New orders not ringing");
  assert.deepEqual(
    ticket.thread?.map((m) => m.by),
    ["shop", "mitra", "shop", "mitra"]
  );
  assert.match(ticket.thread![1].text, /Sound and alerts/);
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

test("orders through VyapaarMate carry the ₹5 handling fee outside GST; counter bills and the shop's own orders don't", () => {
  const world = seedWorld(NOW);
  const shop = world.shops["s_sai"];
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
  const args = { shopId: "s_sai", customer: { name: "Ravi Kumar", phone: "9876501234", updates: false, offers: false }, type: "PICKUP" as const, lines: [{ itemId: item.id, qty: 2 }], method: "UPI" as const };
  const placed = runMutation(world, { id: "f1", name: "order.place", args, at: NOW }, customer, NOW);
  const order = placed.changes.find((c) => c.table === "orders" && c.op === "put") as { row: Order };
  const taxable = item.price * 2;
  assert.equal(order.row.source, "app");
  assert.equal(order.row.platformFee, 500);
  assert.equal(order.row.gst, Math.round((taxable * shop.gstBps) / 10000), "GST is on the items only");
  assert.equal(order.row.total, taxable + order.row.gst + 500);
  const own = runMutation(world, { id: "f2", name: "order.place", args, at: NOW }, owner, NOW);
  const ownRow = (own.changes.find((c) => c.table === "orders" && c.op === "put") as { row: Order }).row;
  assert.equal(ownRow.source, "counter");
  assert.equal(ownRow.platformFee ?? 0, 0);
  const bill = runMutation(world, { id: "f3", name: "order.counter", args: { shopId: "s_sai", lines: [{ itemId: item.id, qty: 1 }], customer: null, type: "PICKUP", method: "CASH", done: true }, at: NOW }, owner, NOW);
  assert.equal((bill.changes.find((c) => c.table === "orders" && c.op === "put") as { row: Order }).row.source, "counter");
  // A business whose balance can't cover more orders takes none online; its counter keeps working.
  const paused = { ...world, shops: { ...world.shops, s_sai: { ...shop, fees: { balance: 0, open: 0, paused: true } } } };
  assert.throws(() => runMutation(paused, { id: "f4", name: "order.place", args, at: NOW }, customer, NOW), /isn't taking orders through VyapaarMate/);
  assert.doesNotThrow(() => runMutation(paused, { id: "f5", name: "order.counter", args: { shopId: "s_sai", lines: [{ itemId: item.id, qty: 1 }], customer: null, type: "PICKUP", method: "CASH", done: true }, at: NOW }, owner, NOW));
});

test("paying at the counter follows the customer's record and the shop's rule; clinics never refuse", () => {
  const world = seedWorld(NOW);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
  const args = { shopId: "s_sai", customer: { name: "Ravi Kumar", phone: "9876501234", updates: false, offers: false }, type: "PICKUP" as const, lines: [{ itemId: item.id, qty: 1 }], method: "CASH" as const };
  const ravi: Actor = { ...customer, phone: "9876501234" };
  assert.throws(() => runMutation(world, { id: "c1", name: "order.place", args, at: NOW }, { ...ravi, payAtCounter: false }, NOW), /Pay now by UPI/);
  assert.doesNotThrow(() => runMutation(world, { id: "c2", name: "order.place", args: { ...args, method: "UPI" }, at: NOW }, { ...ravi, payAtCounter: false }, NOW));
  assert.doesNotThrow(() => runMutation(world, { id: "c3", name: "order.place", args, at: NOW }, { ...ravi, payAtCounter: true }, NOW));
  const set = (patch: object) => ({ ...world, shops: { ...world.shops, s_sai: { ...world.shops.s_sai, ...patch } } });
  assert.throws(() => runMutation(set({ counterPay: "off" }), { id: "c4", name: "order.place", args, at: NOW }, ravi, NOW), /takes payment when you order/);
  assert.throws(() => runMutation(set({ counterPay: "known" }), { id: "c5", name: "order.place", args, at: NOW }, ravi, NOW), /first-time customers/);
  assert.throws(() => runMutation(set({ counterMax: 100 }), { id: "c6", name: "order.place", args, at: NOW }, ravi, NOW), /are paid when you order/);
  const clinic = Object.values(world.shops).find((s) => s.kind === "clinic");
  if (clinic) {
    const svc = Object.values(world.items).find((i) => i.shopId === clinic.id && i.available)!;
    const booking = { ...args, shopId: clinic.id, type: "SERVICE_AT_LOCATION" as const, lines: [{ itemId: svc.id, qty: 1 }], slot: NOW + 3 * 3_600_000 };
    assert.doesNotThrow(() => runMutation(world, { id: "c7", name: "order.place", args: booking, at: NOW }, { ...ravi, payAtCounter: false }, NOW), "a patient is never refused for missed orders elsewhere");
  }
});

test("not collected: only for unpaid orders, 30 minutes after ready; the customer can say they collected it", () => {
  let world = seedWorld(NOW);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
  const ravi: Actor = { ...customer, phone: "9876501234" };
  const placed = runMutation(world, { id: "n1", name: "order.place", args: { shopId: "s_sai", customer: { name: "Ravi Kumar", phone: "9876501234", updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: item.id, qty: 1 }], method: "CASH" }, at: NOW }, ravi, NOW);
  world = applyChanges(world, placed.changes);
  const id = (placed.changes.find((c) => c.table === "orders") as { id: string }).id;
  world = applyChanges(world, runMutation(world, { id: "n2a", name: "order.status", args: { orderId: id, status: "ACCEPTED" }, at: NOW }, owner, NOW).changes);
  assert.throws(() => runMutation(world, { id: "n2", name: "order.noshow", args: { orderId: id }, at: NOW }, owner, NOW), /Mark the order ready first/);
  world = applyChanges(world, runMutation(world, { id: "n3", name: "order.status", args: { orderId: id, status: "READY" }, at: NOW }, owner, NOW).changes);
  assert.throws(() => runMutation(world, { id: "n4", name: "order.noshow", args: { orderId: id }, at: NOW + 10 * 60_000 }, owner, NOW + 10 * 60_000), /Give them until/);
  const later = NOW + 31 * 60_000;
  assert.throws(() => runMutation(world, { id: "n5", name: "order.noshow", args: { orderId: id }, at: later }, ravi, later), /owner/);
  const marked = runMutation(world, { id: "n6", name: "order.noshow", args: { orderId: id }, at: later }, owner, later);
  assert.equal(marked.kind, "order.noshow");
  world = applyChanges(world, marked.changes);
  assert.equal(world.orders[id].status, "CANCELLED");
  assert.equal(world.orders[id].noShow, true);
  assert.ok(Object.values(world.messages).some((m) => m.orderId === id && /I collected it/.test(m.text)));
  const disputed = runMutation(world, { id: "n7", name: "order.dispute", args: { orderId: id }, at: later }, ravi, later);
  world = applyChanges(world, disputed.changes);
  assert.equal(world.orders[id].disputed, true);
  assert.ok(Object.values(world.tickets).some((t) => t.orderId === id && t.priority === "HIGH"));
  assert.throws(() => runMutation(world, { id: "n8", name: "order.dispute", args: { orderId: id }, at: later }, ravi, later), /already has this/);
});

test("a customer cancels an order only until the shop accepts it, paid or not", () => {
  let world = seedWorld(NOW);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
  const ravi: Actor = { ...customer, phone: "9876501234" };
  const place = (method: "CASH" | "UPI", id: string, accept = true) => {
    const r = runMutation(world, { id, name: "order.place", args: { shopId: "s_sai", customer: { name: "Ravi Kumar", phone: "9876501234", updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: item.id, qty: 1 }], method }, at: NOW }, ravi, NOW);
    world = applyChanges(world, r.changes);
    const orderId = (r.changes.find((c) => c.table === "orders") as { id: string }).id;
    if (accept) world = applyChanges(world, runMutation(world, { id: `${id}a`, name: "order.status", args: { orderId, status: "ACCEPTED" }, at: NOW }, owner, NOW).changes);
    return orderId;
  };
  // Once the shop has started on it, the shop would lose the food: the customer calls instead.
  const unpaid = place("CASH", "l1");
  assert.throws(() => runMutation(world, { id: "l2", name: "order.cancel", args: { orderId: unpaid, reason: "Can't come" }, at: NOW }, ravi, NOW), /Call them/);
  const paid = place("UPI", "l3");
  world = applyChanges(world, runMutation(world, { id: "l4", name: "payment.record", args: { orderId: paid, method: "UPI" }, at: NOW }, owner, NOW).changes);
  assert.throws(() => runMutation(world, { id: "l5", name: "order.cancel", args: { orderId: paid, reason: "Changed mind" }, at: NOW }, ravi, NOW), /Call them/);
  // Before the shop accepts, cancelling costs no one anything and is not marked late.
  const waiting = place("CASH", "l6", false);
  world = applyChanges(world, runMutation(world, { id: "l7", name: "order.cancel", args: { orderId: waiting, reason: "Ordered twice" }, at: NOW }, ravi, NOW).changes);
  assert.equal(world.orders[waiting].status, "CANCELLED");
  assert.notEqual(world.orders[waiting].lateCancel, true);
});

