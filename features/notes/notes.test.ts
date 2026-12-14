import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyWorld, istDay, type DayStat, type Item, type Message, type Order, type Shop, type World } from "../sync/model";
import { forecastDay, pastDays } from "../mitra/engine";
import { buildNotes } from "./notes";

const DAY = 86_400_000;
// Sunday 13 December 2026, 6:30 pm in India.
const NOW = Date.parse("2026-12-13T18:30:00+05:30");
const at = (day: string, hhmm = "09:00") => Date.parse(`${day}T${hhmm}:00+05:30`);
const TODAY = istDay(NOW);

let n = 100;
function order(createdAt: number, part: Partial<Order> = {}): Order {
  n += 1;
  return {
    id: `o${n}`,
    shopId: "s1",
    token: n,
    publicToken: `p${n}`,
    customerId: "c1",
    customer: "Ravi Teja",
    phone: "",
    type: "PICKUP",
    lines: [{ itemId: "i1", name: "Masala dosa", qty: 2, price: 6000 }],
    subtotal: 12000,
    discount: 0,
    gst: 0,
    deliveryFee: 0,
    total: 12000,
    offerCode: "",
    status: "DELIVERED",
    pay: "COMPLETED",
    method: "UPI",
    note: "",
    slot: null,
    steps: [],
    cancelReason: "",
    createdAt,
    updatedAt: createdAt,
    ...part
  };
}

function world(part: Partial<Shop> = {}, history = true): World {
  const w = emptyWorld();
  w.shops.s1 = { id: "s1", name: "Sai Tiffins", kind: "tiffin", plan: "GROWTH", ...part } as Shop;
  w.items.i1 = { id: "i1", shopId: "s1", categoryId: "k", name: "Masala dosa", price: 6000, available: true, stock: null, sold: 0 } as Item;
  w.items.i2 = { id: "i2", shopId: "s1", categoryId: "k", name: "Filter coffee", price: 2500, available: true, stock: 3, sold: 0 } as Item;
  w.items.i3 = { id: "i3", shopId: "s1", categoryId: "k", name: "Pongal", price: 5000, available: true, stock: 0, sold: 0 } as Item;
  w.items.x = { id: "x", shopId: "other", categoryId: "k", name: "Not ours", price: 5000, available: true, stock: 0, sold: 0 } as Item;
  if (history)
    for (let back = 1; back <= 20; back++) {
      const day = istDay(NOW - back * DAY);
      w.history.push({ shopId: "s1", day, orders: 10, sales: 100000, topItem: "Masala dosa", soldOutAt: null, hours: Array.from({ length: 24 }, (_, h) => (h === 8 ? 6 : h === 9 ? 4 : 0)) } as DayStat);
    }
  return w;
}

const put = (w: World, o: Order) => (w.orders[o.id] = o);
const ids = (w: World, now = NOW) => buildNotes(w, "s1", now).map((x) => x.id);
const find = (w: World, id: string, now = NOW) => buildNotes(w, "s1", now).find((x) => x.id.startsWith(id));

test("new orders today, by the business's word for them; yesterday's and others' are left out", () => {
  const w = world();
  const o = put(w, order(at(TODAY, "17:50"), { status: "NEW", pay: "PENDING", method: "CASH" }));
  put(w, order(at(istDay(NOW - DAY), "17:50"), { status: "NEW", pay: "PENDING" }));
  put(w, order(at(TODAY, "17:55"), { status: "NEW", shopId: "other" }));
  const note = find(w, "new:");
  assert.deepEqual([note?.title, note?.rest, note?.cat, note?.week, note?.at], [`New order #${o.token}`, ", Ravi, ₹120", "orders", false, o.createdAt]);
  assert.deepEqual(note?.link, { to: "order", id: o.id, token: o.token });
  assert.equal(ids(w).filter((id) => id.startsWith("new:")).length, 1);
  const salon = world({ kind: "salon" });
  put(salon, order(at(TODAY, "11:00"), { status: "NEW" }));
  assert.match(find(salon, "new:")?.title ?? "", /^New booking #/);
});

test("UPI to check: a customer's claim with its reference, else an unpaid UPI order", () => {
  const w = world();
  put(w, order(at(TODAY, "10:00"), { pay: "PENDING", status: "ACCEPTED", claim: { at: at(TODAY, "10:02"), ref: "123456789012", amount: 12000, open: true, tries: 0 } }));
  put(w, order(at(TODAY, "11:00"), { pay: "PENDING", status: "ACCEPTED", customer: "Swathi" }));
  put(w, order(at(TODAY, "12:00"), { pay: "PENDING", status: "CANCELLED" }));
  const money = buildNotes(w, "s1", NOW).filter((x) => x.cat === "money");
  assert.deepEqual(
    money.map((x) => [x.title, x.sub]),
    [
      ["Swathi is paying ₹120 by UPI", "Check your bank app, then tap Received"],
      ["Ravi says they paid ₹120 by UPI", "UPI ref 123456789012. Check your bank app, then tap Received"]
    ]
  );
});

test("stock running low and sold out are current states, shown without a time", () => {
  const notes = buildNotes(world(), "s1", NOW).filter((x) => x.id.startsWith("stock:"));
  assert.deepEqual(notes.map((x) => [x.title, x.timeless]).sort(), [["Filter coffee: 3 left", true], ["Pongal: sold out", true]]);
});

test("ratings of 3 or less, customers who say they collected, and messages that didn't go, from the last 7 days", () => {
  const w = world();
  put(w, order(at(TODAY, "09:00"), { rating: { stars: 2, tags: ["Cold"], note: "Dosa was cold", at: at(TODAY, "10:00") } }));
  put(w, order(at(TODAY, "09:10"), { rating: { stars: 5, tags: [], note: "", at: at(TODAY, "10:00") } }));
  put(w, order(NOW - 9 * DAY, { rating: { stars: 1, tags: [], note: "", at: NOW - 9 * DAY } }));
  put(w, order(NOW - 2 * DAY, { disputed: true, noShow: true, status: "CANCELLED" }));
  w.messages.m1 = { id: "m1", shopId: "s1", customerId: "c1", orderId: null, kind: "reminder", text: "Hi", status: "FAILED", at: NOW - DAY } as Message;
  w.messages.m2 = { id: "m2", shopId: "s1", customerId: "c1", orderId: null, kind: "reminder", text: "Hi", status: "DELIVERED", at: NOW - DAY } as Message;
  w.customers.c1 = { id: "c1", shopId: "s1", name: "Ravi Teja" } as World["customers"][string];
  const notes = buildNotes(w, "s1", NOW);
  const rated = notes.filter((x) => x.id.startsWith("rated:"));
  assert.equal(rated.length, 1);
  assert.match(rated[0].title, /^Ravi rated #\d+: 2 of 5$/);
  assert.equal(rated[0].sub, "Dosa was cold");
  assert.equal(notes.filter((x) => x.id.startsWith("disputed:")).length, 1);
  const failed = notes.filter((x) => x.id.startsWith("failed:"));
  assert.deepEqual([failed.length, failed[0]?.title, failed[0]?.week], [1, "WhatsApp message to Ravi didn't go", true]);
});

test("Mitra's plan is the same range the Today board shows, after 5:45 am, only with a forecast", () => {
  const w = world();
  const f = forecastDay(pastDays({ world: w, shopId: "s1", now: NOW }), TODAY);
  assert.ok(f);
  const note = find(w, "mitra-plan:");
  assert.deepEqual([note?.title, note?.sub, note?.at], ["Mitra: today's plan is ready", `${f.low} to ${f.high} orders expected`, at(TODAY, "05:45")]);
  assert.equal(find(w, "mitra-plan:", at(TODAY, "05:30")), undefined, "not before it is made");
  assert.equal(find(world({}, false), "mitra-plan:"), undefined, "no forecast, no plan");
  assert.match(find(world({ kind: "clinic" }), "mitra-plan:")?.sub ?? "", /patients expected$/);
});

test("the weekly report comes on Monday with the week before's real totals", () => {
  const note = find(world(), "weekly:");
  assert.deepEqual([note?.title, note?.sub, note?.at, note?.week], ["Your weekly report", "₹7,000 from 70 orders, the same as the week before", at("2026-12-07", "09:00"), true]);
  assert.equal(find(world({}, false), "weekly:"), undefined, "no orders that week, no report");
});

test("plan notes follow the server's reminder days; FSSAI has no expiry date to warn about", () => {
  const trial = find(world({ plan: "PRO", planStatus: "trialing", planEnds: NOW + 10 * DAY }), "plan:");
  assert.deepEqual([trial?.title, trial?.at], ["Free Pro ends in 10 days", NOW + 10 * DAY - 15 * DAY]);
  assert.equal(find(world({ plan: "PRO", planStatus: "trialing", planEnds: NOW + 40 * DAY }), "plan:"), undefined);
  assert.equal(find(world({ plan: "GROWTH", planStatus: "active", planEnds: NOW + 2 * DAY }), "plan:")?.title, "Your Growth period ends in 2 days");
  assert.equal(find(world({ plan: "GROWTH", planStatus: "past_due", planEnds: NOW - DAY }), "plan:")?.chip?.[0], "bad");
  assert.equal(find(world({ plan: "FREE", planEnds: null }), "plan:"), undefined);
  assert.ok(!ids(world({ fssai: "12345678901234" })).some((id) => /fssai/i.test(id)));
});

test("plan payments being checked, and the order fees balance", () => {
  const w = world({ planClaim: { id: "pc1", amount: 29_900, via: "upi", ref: "123456789012", at: NOW - DAY, status: "open" } });
  assert.equal(find(w, "claim:")?.title, "Your payment of ₹299 is being checked");
  assert.equal(find(world({ fees: { balance: 3000, open: 0, paused: false } }), "fees:")?.title, "Balance covers 2 more online orders");
  const paused = find(world({ fees: { balance: 0, open: 0, paused: true } }), "fees:");
  assert.deepEqual([paused?.title, paused?.chip?.[0], paused?.link], ["Online orders are paused", "bad", { to: "money" }]);
  assert.equal(find(world({ fees: { balance: 150_000, open: 0, paused: false } }), "fees:"), undefined);
});

test("newest first, and nothing older than a week", () => {
  const w = world();
  put(w, order(at(TODAY, "17:50"), { status: "NEW" }));
  const notes = buildNotes(w, "s1", NOW);
  assert.deepEqual(notes.map((x) => x.at), [...notes.map((x) => x.at)].sort((a, b) => b - a));
  assert.ok(notes.every((x) => x.at > NOW - 7 * DAY));
});

test("tips say only what the records show, with WhatsApp at 86 paise a message", async () => {
  const { buildTips } = await import("./tips");
  const w = world();
  assert.deepEqual(buildTips(w, "s1", NOW), [], "no reasons, no tips");
  w.customers.a = { id: "a", shopId: "s1", name: "A", phone: "", updates: false, offers: true, orders: 3, spent: 0, firstAt: NOW - 30 * DAY, lastAt: NOW - 10 * DAY } as World["customers"][string];
  w.customers.b = { id: "b", shopId: "s1", name: "B", phone: "", updates: true, offers: true, orders: 3, spent: 0, firstAt: NOW - 30 * DAY, lastAt: NOW - 9 * DAY } as World["customers"][string];
  const tips = buildTips(w, "s1", NOW);
  assert.deepEqual(tips.map((t) => t.title), ["1 customer doesn't get Ready messages", "Remind 2 regulars you haven't seen in a week"]);
  assert.equal(tips[1].why, "Why: They agreed to offers. About ₹1.72 + GST in WhatsApp costs");
  assert.deepEqual(buildTips(world({ kind: "salon" }), "s1", NOW).map((t) => t.id), [], "no Ready messages for bookings");
});
