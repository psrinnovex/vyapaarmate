import assert from "node:assert/strict";
import { test } from "node:test";
import { applyChanges, runMutation, type Actor, type Mutation, type Offer, type Order, type World } from "./model";
import { seedWorld } from "./seed";
import { offerDiscount, offerGiven, offerProblem, offerState, offerWords, shownOffer, usesBy } from "./offers";

const pct: Offer = { id: "f1", shopId: "s1", code: "SAT15", title: "15% off", percent: 15, minOrder: 20000, active: true, uses: 0 };
const flat: Offer = { id: "f2", shopId: "s1", code: "FLAT50", title: "₹50 off", percent: 0, rupees: 5000, minOrder: 30000, active: true, uses: 4, starts: "2026-12-10", ends: "2026-12-20", perCustomer: 1 };

test("discounts: a percent rounded to the rupee, a flat amount never above the bill", () => {
  assert.equal(offerDiscount(pct, 23300), 3500);
  assert.equal(offerDiscount(flat, 31000), 5000);
  assert.equal(offerDiscount({ percent: 0, rupees: 5000 }, 3000), 3000);
});

test("words say what the customer gets, when and how often", () => {
  assert.equal(offerWords(pct, "2026-12-14"), "15% off orders of ₹200 or more");
  assert.equal(offerWords(flat, "2026-12-14"), "₹50 off orders of ₹300 or more, until 20 Dec, once per customer");
  assert.equal(offerWords(flat, "2026-12-01"), "₹50 off orders of ₹300 or more, from 10 Dec to 20 Dec, once per customer");
  assert.equal(offerWords({ ...pct, minOrder: 0, perCustomer: 3 }, "2026-12-14"), "15% off any order, 3 times per customer");
});

test("an offer is on only between its days, and while switched on", () => {
  assert.deepEqual(["2026-12-09", "2026-12-10", "2026-12-20", "2026-12-21"].map((d) => offerState(flat, d)), ["later", "on", "on", "ended"]);
  assert.equal(offerState({ ...flat, active: false }, "2026-12-14"), "off");
  assert.equal(offerProblem(flat, "FLAT50", "Sai Tiffins", 31000, "2026-12-21"), "FLAT50 ended on 20 Dec.");
  assert.equal(offerProblem(flat, "FLAT50", "Sai Tiffins", 31000, "2026-12-09"), "FLAT50 starts on 10 Dec.");
  assert.equal(offerProblem(flat, "FLAT50", "Sai Tiffins", 29900, "2026-12-14"), "FLAT50 works on orders of ₹300 or more.");
  assert.equal(offerProblem(flat, "FLAT50", "Sai Tiffins", 31000, "2026-12-14", 1), "You've already used FLAT50.");
  assert.equal(offerProblem(flat, "FLAT50", "Sai Tiffins", 31000, "2026-12-14", 0), null);
  assert.equal(offerProblem(undefined, "NOPE", "Sai Tiffins", 31000, "2026-12-14"), "The code NOPE is not active at Sai Tiffins.");
});

test("the shop page shows the offer that is on today, most used first", () => {
  const offers = { f1: pct, f2: flat, f3: { ...pct, id: "f3", code: "OLD", uses: 99, ends: "2026-12-01" } };
  assert.equal(shownOffer(offers, "s1", "2026-12-14")?.code, "FLAT50");
  assert.equal(shownOffer(offers, "s1", "2026-12-25")?.code, "SAT15");
});

// ---------- the order model keeps to the same rules ----------

const NOW = Date.parse("2026-12-14T10:00:00+05:30");
const owner: Actor = { role: "owner", shopId: "s_sai", device: "owner-phone" };
const customer: Actor = { role: "customer", shopId: null, device: "customer-phone" };
let n = 0;
function shopWorld(): World {
  const w = seedWorld(NOW);
  for (const id of Object.keys(w.offers)) if (w.offers[id].shopId === "s_sai") delete w.offers[id];
  w.offers.f2 = { ...flat, shopId: "s_sai" };
  return w;
}
const item = (w: World) => Object.values(w.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null && i.price >= 15000) ?? Object.values(w.items).find((i) => i.shopId === "s_sai" && i.available && i.stock === null)!;
function run(w: World, name: Mutation["name"], args: unknown, actor: Actor, now = NOW): { world: World } | { error: string } {
  n += 1;
  try {
    const draft = runMutation(w, { id: `t${n}`, name, args, at: now } as Mutation, actor, now);
    return { world: applyChanges(w, draft.changes) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
const place = (w: World, now = NOW) => {
  const i = item(w);
  return run(w, "order.place", { shopId: "s_sai", customer: { name: "Ravi", phone: "9876543210", updates: true, offers: true }, lines: [{ itemId: i.id, qty: Math.ceil(31000 / i.price) }], type: "PICKUP", method: "UPI", offerCode: "FLAT50" }, customer, now);
};
const err = (r: { world: World } | { error: string }) => ("error" in r ? r.error : "");

test("orders take a flat offer, refuse it outside its days, and once per customer", () => {
  const first = place(shopWorld());
  assert.ok("world" in first, err(first));
  const w = (first as { world: World }).world;
  const order = Object.values(w.orders).find((o) => o.offerCode === "FLAT50") as Order;
  assert.equal(order.discount, 5000);
  assert.equal(err(place(w)), "You've already used FLAT50.");
  assert.equal(err(place(shopWorld(), Date.parse("2026-12-21T10:00:00+05:30"))), "FLAT50 ended on 20 Dec.");
  assert.equal(usesBy(w.orders, "s_sai", "9876543210", "FLAT50"), 1);
  assert.equal(offerGiven(w.orders, { ...flat, shopId: "s_sai" }, NOW), 5000);
});

test("owners add rupee offers with days and a limit, checked the same everywhere", () => {
  const w = shopWorld();
  const add = (args: Record<string, unknown>) => run(w, "offer.add", { shopId: "s_sai", code: "NEW50", title: "", percent: 0, minOrder: 30000, ...args }, owner);
  const ok = add({ rupees: 5000, starts: "2026-12-14", ends: "2026-12-31", perCustomer: 2 });
  assert.ok("world" in ok, err(ok));
  const made = Object.values((ok as { world: World }).world.offers).find((o) => o.code === "NEW50");
  assert.deepEqual(made && [made.rupees, made.percent, made.starts, made.ends, made.perCustomer, made.title], [5000, 0, "2026-12-14", "2026-12-31", 2, "₹50 off orders of ₹300 or more"]);
  assert.equal(err(add({ rupees: 30000 })), "The discount must be less than the minimum order.");
  assert.equal(err(add({ percent: 10, rupees: 5000 })), "Choose a percent or a rupee discount, not both.");
  assert.equal(err(add({ percent: 0 })), "Choose a discount between 1% and 50%.");
  assert.equal(err(add({ rupees: 5000, starts: "2026-12-20", ends: "2026-12-19" })), "The end can't be before the start.");
  assert.equal(err(add({ rupees: 5000, starts: "2026-12-01", ends: "2026-12-10" })), "The end day has already passed.");
  assert.equal(err(add({ rupees: 5000, perCustomer: 50 })), "Allow 1 to 20 uses per customer, or no limit.");
});
