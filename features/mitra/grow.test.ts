import { test } from "node:test";
import assert from "node:assert/strict";
import { seedWorld } from "../sync/seed";
import type { Customer, Item, Order, World } from "../sync/model";
import { pastDays } from "./engine";
import { growAnswer, growPlan } from "./grow";

const NOW = Date.parse("2026-11-26T04:30:00Z"); // Thursday, 10:00 am in India
const DAY = 86_400_000;

const plan = (world: World, shopId: string, now = NOW) => growPlan({ world, shopId, now }, pastDays({ world, shopId, now }))!;
const ids = (world: World, shopId: string, now = NOW) => plan(world, shopId, now).steps.map((s) => s.id);

/** A shop that has just signed up: approved, nothing on the menu, no orders, no UPI, no pin. */
function freshShop(status: "APPROVED" | "PENDING" | "REJECTED" = "APPROVED") {
  const world = seedWorld(NOW);
  const shop = world.shops.s_lakshmi;
  world.shops.s_lakshmi = { ...shop, status, upi: "", geo: null, autoConfirm: false, reviewNote: status === "REJECTED" ? "Add a clear photo of your FSSAI licence" : "" };
  for (const item of Object.values(world.items)) if (item.shopId === "s_lakshmi") delete world.items[item.id];
  return world;
}

function addItems(world: World, shopId: string, n: number, photo: string | null = null) {
  const category = Object.values(world.categories).find((c) => c.shopId === shopId)?.id ?? "c_x";
  for (let i = 0; i < n; i++) {
    const item: Item = { id: `i_t${i}`, shopId, categoryId: category, name: `Dish ${i + 1}`, price: 4000, available: true, stock: null, sold: 0, photo };
    world.items[item.id] = item;
  }
}

test("a new shop is told what stops its first order, in that order, at most three things", () => {
  const world = freshShop();
  const p = plan(world, "s_lakshmi");
  assert.equal(p.stage, "setup");
  assert.deepEqual(ids(world, "s_lakshmi"), ["menu", "upi", "pin"]);
  assert.equal(p.steps[0].title, "Add your first 5 items");
  assert.equal(p.steps[0].to, "menu");
  assert.equal(p.yesterday, null, "no orders, nothing to read yet");
  for (const s of p.steps) {
    assert.ok(!/[.!]$/.test(s.title) && !/[.!]$/.test(s.why), `one-sentence strings without a period: ${s.title} / ${s.why}`);
    assert.ok(!/!/.test(s.title + s.why));
  }
});

test("a salon is asked for services and a kirana for products, not items", () => {
  const world = freshShop();
  world.shops.s_lakshmi = { ...world.shops.s_lakshmi, kind: "salon" };
  assert.equal(plan(world, "s_lakshmi").steps[0].title, "Add your first 5 services");
  world.shops.s_lakshmi = { ...world.shops.s_lakshmi, kind: "kirana" };
  addItems(world, "s_lakshmi", 2);
  assert.equal(plan(world, "s_lakshmi").steps[0].title, "Add 3 more products");
});

test("a clinic starts with one consultation and is never told to chase patients with offers", () => {
  const world = freshShop();
  world.shops.s_lakshmi = { ...world.shops.s_lakshmi, kind: "clinic" };
  const p = plan(world, "s_lakshmi");
  assert.equal(p.steps[0].title, "Add your first service");
  assert.match(p.steps[0].why, /^Patients can't book/);
  const trading = seedWorld(NOW);
  const care = plan(trading, "s_care");
  assert.equal(care.stage, "growing");
  for (const s of care.steps) assert.ok(!["regulars", "repeat", "price", "slow", "soldout"].includes(s.id), `a clinic got ${s.id}`);
  assert.match(care.headline, /visits?/);
});

test("a shop in review is told the team is checking it, and can still get its menu ready", () => {
  const world = freshShop("PENDING");
  const p = plan(world, "s_lakshmi");
  assert.equal(p.stage, "setup");
  assert.match(p.headline, /checking/);
  assert.equal(p.steps[0].id, "menu");
});

test("a shop sent back for changes sees the team's note first", () => {
  const world = freshShop("REJECTED");
  const p = plan(world, "s_lakshmi");
  assert.equal(p.steps[0].id, "review");
  assert.equal(p.steps[0].why, "Add a clear photo of your FSSAI licence");
  assert.equal(p.steps[0].to, "profile");
});

test("with a menu and no orders yet, Mitra's first job is getting the shop shared", () => {
  const world = freshShop();
  world.shops.s_lakshmi = { ...world.shops.s_lakshmi, upi: "lakshmi@upi", geo: { lat: 17.4, lng: 78.4 } };
  addItems(world, "s_lakshmi", 6, "img_1");
  const p = plan(world, "s_lakshmi");
  assert.equal(p.stage, "first");
  assert.deepEqual(ids(world, "s_lakshmi"), ["share", "qr"]);
  assert.equal(p.steps[0].to, "qr");
  assert.match(p.headline, /No orders yet/);
});

test("photos are asked for when most of the menu has none", () => {
  const world = freshShop();
  world.shops.s_lakshmi = { ...world.shops.s_lakshmi, upi: "lakshmi@upi", geo: { lat: 17.4, lng: 78.4 } };
  addItems(world, "s_lakshmi", 6);
  const p = plan(world, "s_lakshmi");
  assert.deepEqual(p.steps.map((s) => s.id), ["photos", "share", "qr"]);
  assert.equal(p.steps[0].title, "Add photos to 6 items");
});

test("a trading shop gets yesterday's read against a usual day of that weekday", () => {
  const world = seedWorld(NOW);
  const p = plan(world, "s_sai");
  assert.equal(p.stage, "growing");
  const y = p.yesterday!;
  assert.equal(y.day, "2026-11-25");
  const days = pastDays({ world, shopId: "s_sai", now: NOW });
  const wed = days.find((d) => d.day === "2026-11-25")!;
  assert.equal(y.orders, wed.orders);
  assert.equal(y.sales, wed.sales);
  assert.match(y.words, /^\d+ orders? and ₹[\d,]+ yesterday/);
  assert.ok(p.steps.length >= 1 && p.steps.length <= 3);
});

test("money waiting on UPI comes first, then regulars who agreed to offers and went quiet", () => {
  const world = seedWorld(NOW);
  for (const o of Object.values(world.orders)) if (o.shopId === "s_sai") world.orders[o.id] = { ...o, pay: "COMPLETED" };
  const order = Object.values(world.orders).find((o) => o.shopId === "s_sai")!;
  world.orders[order.id] = { ...order, method: "UPI", pay: "PENDING", status: "DELIVERED", createdAt: NOW - 3 * 3_600_000 } as Order;
  const away: Customer = { id: "u_away", shopId: "s_sai", name: "Ravi Kumar", phone: "9876500001", updates: true, offers: true, orders: 6, spent: 90000, firstAt: NOW - 60 * DAY, lastAt: NOW - 12 * DAY };
  world.customers[away.id] = away;
  const p = plan(world, "s_sai");
  assert.equal(p.steps[0].id, "unpaid");
  assert.equal(p.steps[0].title, "Check 1 UPI payment");
  assert.equal(p.steps[0].to, "paymentsCheck");
  assert.equal(p.steps[1].id, "regulars");
  assert.equal(p.steps[1].to, "regulars");
});

test("an item nobody ordered for two weeks is named, for a shop with enough orders to tell", () => {
  const world = seedWorld(NOW);
  const item = Object.values(world.items).find((i) => i.shopId === "s_sai")!;
  // Fifty orders over the last two weeks, none with this item.
  const other = Object.values(world.items).find((i) => i.shopId === "s_sai" && i.id !== item.id)!;
  const template = Object.values(world.orders).find((o) => o.shopId === "s_sai")!;
  for (const id of Object.keys(world.orders)) if (world.orders[id].shopId === "s_sai") delete world.orders[id];
  for (let i = 0; i < 50; i++) {
    world.orders[`o_slow${i}`] = { ...template, id: `o_slow${i}`, status: "DELIVERED", pay: "COMPLETED", createdAt: NOW - (1 + (i % 13)) * DAY, lines: [{ itemId: other.id, name: other.name, qty: 1, price: other.price }] };
  }
  for (const c of Object.values(world.customers)) if (c.shopId === "s_sai") world.customers[c.id] = { ...c, lastAt: NOW - DAY };
  const slow = plan(world, "s_sai").steps.find((s) => s.id === "slow");
  assert.ok(slow, JSON.stringify(plan(world, "s_sai").steps));
  assert.match(slow!.title, /hasn't sold in 2 weeks$/);
});

test("Mitra answers how to grow from the same plan", () => {
  const world = freshShop();
  const words = growAnswer(plan(world, "s_lakshmi"));
  assert.match(words, /Add your first 5 items/);
  assert.match(words, /Add your UPI ID/);
  const busy = growAnswer(plan(seedWorld(NOW), "s_sai"));
  assert.match(busy, /yesterday/);
});

test("another shop's rows never change the plan", () => {
  const world = seedWorld(NOW);
  const before = JSON.stringify(plan(world, "s_sai"));
  addItems(world, "s_glow", 3);
  world.customers.u_glow = { id: "u_glow", shopId: "s_glow", name: "Asha", phone: "9876500002", updates: true, offers: true, orders: 9, spent: 1, firstAt: NOW - 90 * DAY, lastAt: NOW - 20 * DAY };
  assert.equal(JSON.stringify(plan(world, "s_sai")), before);
});
