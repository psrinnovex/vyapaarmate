import { test } from "node:test";
import assert from "node:assert/strict";
import { applyChanges, runMutation, switchesOf, type Actor, type MutationArgs, type MutationName, type Ticket, type World } from "./model";
import { seedWorld } from "./seed";
import { teamCan, teamRoleOf } from "../team";

const NOW = Date.parse("2026-11-26T04:30:00Z"); // 10:00 am in India
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const customer: Actor = { role: "customer", shopId: null, device: "customer-phone" };
const admin: Actor = { role: "admin", shopId: null, device: "admin-web", name: "Sravani", account: "a_sravani" };

let n = 0;
function run<N extends MutationName>(world: World, name: N, args: MutationArgs[N], actor: Actor = admin) {
  const draft = runMutation(world, { id: `m${n++}`, name, args, at: NOW }, actor, NOW);
  return { draft, world: applyChanges(world, draft.changes) };
}

const idli = (world: World) => Object.values(world.items).find((i) => i.shopId === "s_sai" && i.name === "Idli (2)")!;
const order = (itemId: string) => ({ shopId: "s_sai", customer: { name: "Asha", phone: "9876543210", updates: false, offers: false }, type: "PICKUP" as const, lines: [{ itemId, qty: 1 }], method: "UPI" as const });

test("only the VyapaarMate team runs the team's actions", () => {
  const world = seedWorld(NOW);
  assert.throws(() => run(world, "shop.suspend", { shopId: "s_sai", reason: "Fake listings" }, owner), /Only the VyapaarMate team/);
  assert.throws(() => run(world, "note.add", { on: "shop", ref: "s_sai", text: "Called the owner" }, customer), /Only the VyapaarMate team/);
  assert.throws(() => run(world, "item.hide", { itemId: idli(world).id, reason: "Wrong mark" }, owner), /Only the VyapaarMate team/);
});

test("a suspended business takes no orders, and its owner can't reopen it until the team lifts it", () => {
  let world = seedWorld(NOW);
  world = run(world, "shop.suspend", { shopId: "s_sai", reason: "Food safety complaint" }).world;
  assert.equal(world.shops.s_sai.open, false);
  assert.equal(world.shops.s_sai.suspended?.reason, "Food safety complaint");
  assert.throws(() => run(world, "shop.open", { shopId: "s_sai", open: true }, owner), /VyapaarMate suspended Sri Sai Tiffins: Food safety complaint/);
  assert.throws(() => run(world, "order.place", order(idli(world).id), customer), /isn't taking orders through VyapaarMate/);
  assert.throws(() => run(world, "shop.suspend", { shopId: "s_sai", reason: "Again" }), /already suspended/);

  world = run(world, "shop.unsuspend", { shopId: "s_sai" }).world;
  assert.equal(world.shops.s_sai.suspended, null);
  assert.equal(world.shops.s_sai.open, false, "it stays closed until the owner opens it");
  world = run(world, "shop.open", { shopId: "s_sai", open: true }, owner).world;
  assert.ok(run(world, "order.place", order(idli(world).id), customer));
});

test("a business closed with its owner's account takes no orders and can't be opened or approved again", () => {
  const world = applyChanges(seedWorld(NOW), [{ table: "shops", op: "patch", id: "s_sai", patch: { status: "CLOSED", open: false } }]);
  assert.throws(() => run(world, "order.place", order(idli(world).id), customer), /Sri Sai Tiffins has closed on VyapaarMate/);
  assert.throws(() => run(world, "shop.open", { shopId: "s_sai", open: true }, owner), /closed when its owner deleted their account/);
  assert.throws(() => run(world, "shop.review", { shopId: "s_sai", decision: "APPROVED" }), /closed when its owner deleted their account/);
});

test("a hidden item leaves the menu until the team puts it back", () => {
  let world = seedWorld(NOW);
  const item = idli(world);
  const hide = run(world, "item.hide", { itemId: item.id, reason: "Shown with the wrong veg mark" });
  assert.equal(hide.draft.shopId, "s_sai", "in the business's own log, so its people see why");
  world = hide.world;
  assert.throws(() => run(world, "order.place", order(item.id), customer), /no longer on the menu/);
  world = run(world, "item.unhide", { itemId: item.id }).world;
  assert.ok(run(world, "order.place", order(item.id), customer));
});

test("the team's own records go to the platform's log with nothing that names a business's log", () => {
  let world = seedWorld(NOW);
  const note = run(world, "note.add", { on: "shop", ref: "s_sai", text: "Owner asked for a call on Monday" });
  assert.equal(note.draft.shopId, "platform");
  const row = Object.values(note.world.notes)[0];
  assert.equal(row.by, "Sravani");
  assert.equal(row.byId, "a_sravani");
  assert.equal("shopId" in row, false);

  const ticket = world.tickets.t_1;
  world = run(world, "case.assign", { ticketId: ticket.id, assignee: "a_manju" }).world;
  world = run(world, "case.ack", { ticketId: ticket.id }).world;
  assert.throws(() => run(world, "case.ack", { ticketId: ticket.id }), /already acknowledged/);
  const orderId = Object.values(world.orders).find((o) => o.shopId === "s_anna")!.id;
  const linked = run(world, "case.link", { ticketId: ticket.id, orderId });
  assert.equal(linked.draft.shopId, "platform");
  assert.deepEqual({ ...linked.world.cases[ticket.id], at: 0, ackAt: 0 }, { id: ticket.id, assignee: "a_manju", ackAt: 0, orderId, at: 0 });
  assert.equal("shopId" in linked.world.cases[ticket.id], false);
});

test("a listing report closes with what the team did", () => {
  const report: Ticket = { id: "tk_r1", shopId: null, from: "Customer", subject: "Wrong veg mark", priority: "MEDIUM", status: "OPEN", at: NOW, type: "listing", aboutShop: "s_sai", itemId: "x" };
  const world = { ...seedWorld(NOW) };
  world.tickets = { ...world.tickets, [report.id]: report };
  const asked = run(world, "report.close", { ticketId: report.id, outcome: "asked" });
  assert.equal(asked.world.tickets[report.id].status, "WAITING");
  assert.equal(asked.world.cases[report.id].outcome, "asked");
  const hidden = run(world, "report.close", { ticketId: report.id, outcome: "hidden", note: "Egg puff" });
  assert.equal(hidden.world.tickets[report.id].status, "RESOLVED");
  assert.throws(() => run(world, "report.close", { ticketId: "t_1", outcome: "kept" }), /isn't a listing report/);
});

test("the team can write to a business first, in its Help", () => {
  const world = seedWorld(NOW);
  const { draft, world: next } = run(world, "ticket.notice", { shopId: "s_sai", subject: "Your FSSAI licence", detail: "Upload the renewed licence from Settings" });
  assert.equal(draft.shopId, "s_sai");
  const ticket = Object.values(next.tickets).find((t) => t.subject === "Your FSSAI licence")!;
  assert.equal(ticket.status, "WAITING");
  assert.equal(ticket.thread?.[0].by, "team");
  // The business answers on it like any ticket.
  const answered = run(next, "ticket.reply", { ticketId: ticket.id, text: "Uploaded" }, owner);
  assert.equal(answered.world.tickets[ticket.id].status, "OPEN");
});

test("one incident at a time, each step timed, closed with what happened", () => {
  let world = seedWorld(NOW);
  world = run(world, "incident.start", { title: "Export link shared by mistake" }).world;
  const incident = Object.values(world.incidents)[0];
  assert.equal(incident.no, 1);
  assert.throws(() => run(world, "incident.start", { title: "Another" }), /Incident 1 is still open/);
  world = run(world, "incident.step", { incidentId: incident.id, step: 0, done: true }).world;
  assert.equal(world.incidents[incident.id].steps[0], NOW);
  assert.throws(() => run(world, "incident.close", { incidentId: incident.id, note: "done" }), /Write what happened/);
  world = run(world, "incident.close", { incidentId: incident.id, note: "Link revoked within 6 minutes, no download in the logs" }).world;
  assert.equal(world.incidents[incident.id].closedAt, NOW);
  assert.throws(() => run(world, "incident.step", { incidentId: incident.id, step: 1, done: true }), /is closed/);
  const second = Object.values(run(world, "incident.start", { title: "Second" }).world.incidents).find((i) => i.title === "Second");
  assert.equal(second?.no, 2);
});

test("switches start on; pausing Mitra needs a reason", () => {
  let world = seedWorld(NOW);
  assert.deepEqual([switchesOf(world).registrations, switchesOf(world).offers, switchesOf(world).mitra], [true, true, true]);
  assert.throws(() => run(world, "switch.set", { key: "mitra", on: false }), /Say why Mitra is paused/);
  world = run(world, "switch.set", { key: "mitra", on: false, note: "Model giving wrong totals" }).world;
  world = run(world, "switch.set", { key: "offers", on: false }).world;
  assert.equal(switchesOf(world).mitra, false);
  assert.equal(switchesOf(world).mitraNote, "Model giving wrong totals");
  assert.equal(switchesOf(world).offers, false);
  assert.equal(switchesOf(world).registrations, true);
});

test("coupons: a plain code, a sensible value, once each", () => {
  let world = seedWorld(NOW);
  assert.throws(() => run(world, "coupon.add", { code: "no", kind: "percent", value: 10, plan: "growth", limit: null, ends: null }), /4 to 20 capital letters/);
  assert.throws(() => run(world, "coupon.add", { code: "GROW10", kind: "percent", value: 100, plan: "growth", limit: null, ends: null }), /1 to 90, or free days/);
  assert.throws(() => run(world, "coupon.add", { code: "GROW10", kind: "percent", value: 10, plan: "growth", limit: null, ends: "2026-01-01" }), /from today on/);
  world = run(world, "coupon.add", { code: "grow10", kind: "percent", value: 10, plan: "growth", limit: 50, ends: "2027-03-31" }).world;
  assert.equal(world.coupons.GROW10.used, 0);
  assert.throws(() => run(world, "coupon.add", { code: "GROW10", kind: "days", value: 30, plan: "pro", limit: null, ends: null }), /already exists/);
  world = run(world, "coupon.active", { code: "GROW10", active: false }).world;
  assert.equal(world.coupons.GROW10.active, false);
});

test("team roles: agents answer, leads also assign and approve, Admins do the rest", () => {
  assert.equal(teamRoleOf(null), "Admin", "the first accounts have no role and stay full Admins");
  assert.equal(teamCan("Support agent", "ticket.reply"), true);
  assert.equal(teamCan("Support agent", "case.assign"), false);
  assert.equal(teamCan("Support lead", "case.assign"), true);
  assert.equal(teamCan("Support lead", "shop.review"), true);
  assert.equal(teamCan("Support lead", "shop.suspend"), false);
  assert.equal(teamCan("Admin", "shop.suspend"), true);
  assert.equal(teamCan("Support lead", "coupon.add"), false);
});
