import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChanges, runMutation, type Actor, type Mutation, type MutationArgs, type MutationName, type Order, type World } from "./model";
import { seedWorld } from "./seed";

/**
 * While phone codes are off (no WhatsApp yet), customers sign in with a code sent to their email.
 * Such an account has no checked phone: it orders on the number it types, and its orders are its
 * own through the account, not the phone.
 */

// 26 Nov 2026, 10:00 am in India (a Thursday)
const NOW = Date.parse("2026-11-26T04:30:00Z");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const byEmail: Actor = { role: "customer", shopId: null, device: "asha-web", phone: null, account: "a_asha" };
const otherEmail: Actor = { role: "customer", shopId: null, device: "ravi-web", phone: null, account: "a_ravi" };
const guest: Actor = { role: "customer", shopId: null, device: "guest-web", phone: null, account: null };
const byPhone: Actor = { role: "customer", shopId: null, device: "meena-phone", phone: "9876500000", account: "a_meena" };

let n = 0;
function run<N extends MutationName>(world: World, actor: Actor, name: N, args: MutationArgs[N]): World {
  const m = { id: `e${++n}`, name, args, at: NOW } as Mutation;
  return applyChanges(world, runMutation(world, m, actor, NOW).changes);
}
const item = (world: World) => Object.values(world.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
const place = (world: World, actor: Actor, phone = "9876543210") =>
  run(world, actor, "order.place", {
    shopId: "s_sai",
    customer: { name: "Asha", phone, updates: true, offers: false },
    type: "PICKUP",
    lines: [{ itemId: item(world).id, qty: 1 }],
    method: "UPI"
  });
const last = (world: World) => Object.values(world.orders).sort((a, b) => a.createdAt - b.createdAt).at(-1) as Order;

test("someone signed in with an email code orders on the number they type, and the order is theirs", () => {
  const world = place(seedWorld(NOW), byEmail);
  const order = last(world);
  assert.equal(order.phone, "9876543210");
  assert.equal(order.account, "a_asha");
  assert.equal(order.typedPhone, true);
});

test("a visitor who checked neither a phone nor an email can't order", () => {
  assert.throws(() => place(seedWorld(NOW), guest), /verify/i);
});

test("a checked phone still has to be the number on the order, and the order keeps the account too", () => {
  assert.throws(() => place(seedWorld(NOW), byPhone, "9876543210"), /number you verified/i);
  const order = last(place(seedWorld(NOW), byPhone, "9876500000"));
  assert.equal(order.account, "a_meena");
  assert.equal(order.typedPhone, undefined);
});

test("only the account that placed an order can say it is paid, cancel, report or rate it", () => {
  let world = place(seedWorld(NOW), byEmail);
  const order = last(world);
  assert.throws(() => run(world, otherEmail, "payment.claim", { orderId: order.id }), /only the person/i);
  assert.throws(() => run(world, otherEmail, "order.cancel", { orderId: order.id, reason: "Changed my mind" }), /only the person/i);
  assert.throws(() => run(world, otherEmail, "ticket.open", { orderId: order.id, subject: "Wrong item", detail: "" }), /only the person/i);
  world = run(world, byEmail, "payment.claim", { orderId: order.id });
  assert.ok(world.orders[order.id].claim);
  world = run(world, byEmail, "order.cancel", { orderId: order.id, reason: "Changed my mind" });
  assert.equal(world.orders[order.id].status, "CANCELLED");
});

test("an email account's report is answered on its own account", () => {
  let world = place(seedWorld(NOW), byEmail);
  const order = last(world);
  world = run(world, owner, "order.status", { orderId: order.id, status: "ACCEPTED" });
  world = run(world, byEmail, "ticket.open", { orderId: order.id, subject: "Wrong item", detail: "" });
  const ticket = Object.values(world.tickets).find((t) => t.orderId === order.id)!;
  assert.equal(ticket.account, "a_asha");
  world = run(world, byEmail, "ticket.reply", { ticketId: ticket.id, text: "It was the wrong size" });
  assert.equal(world.tickets[ticket.id].thread?.at(-1)?.by, "customer");
  assert.throws(() => run(world, otherEmail, "ticket.reply", { ticketId: ticket.id, text: "Hello" }), /only the team/i);
});

test("a not-collected dispute from an email account is followed on that account", () => {
  let world = place(seedWorld(NOW), byEmail);
  const order = last(world);
  world = run(world, owner, "order.status", { orderId: order.id, status: "ACCEPTED" });
  world = run(world, owner, "order.status", { orderId: order.id, status: "READY" });
  const later = NOW + 40 * 60_000;
  const m = { id: `e${++n}`, name: "order.noshow", args: { orderId: order.id }, at: later } as Mutation;
  world = applyChanges(world, runMutation(world, m, owner, later).changes);
  world = run(world, byEmail, "order.dispute", { orderId: order.id });
  const ticket = Object.values(world.tickets).find((t) => t.orderId === order.id)!;
  assert.equal(ticket.account, "a_asha");
});
