import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyWorld, istDay, type Customer, type DayStat, type Item, type Order, type Payment, type Shop, type World } from "../sync/model";
import { inr } from "../sync/format";
import { answerFor, answerQuestion, spanOf, suggestions } from "./answer";
import type { Period, Topic } from "./understand";

const DAY = 86_400_000;
// Sunday 13 December 2026, 6:30 pm in India.
const NOW = Date.parse("2026-12-13T18:30:00+05:30");
const at = (day: string, hhmm = "09:00") => Date.parse(`${day}T${hhmm}:00+05:30`);

let n = 0;
function order(shopId: string, createdAt: number, part: Partial<Order> = {}): Order {
  n += 1;
  return {
    id: `o${n}`,
    shopId,
    token: n,
    publicToken: `p${n}`,
    customerId: `c${n % 4}`,
    customer: `Customer ${n % 4}`,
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

function world(kind: Shop["kind"] = "tiffin"): World {
  const w = emptyWorld();
  w.shops.s1 = { id: "s1", name: "Sai Tiffins", kind, plan: "GROWTH" } as Shop;
  w.items.i1 = { id: "i1", shopId: "s1", categoryId: "k", name: "Masala dosa", price: 6000, available: true, stock: null, sold: 0 } as Item;
  w.items.i2 = { id: "i2", shopId: "s1", categoryId: "k", name: "Filter coffee", price: 2500, available: true, stock: 3, sold: 0 } as Item;
  w.items.i3 = { id: "i3", shopId: "s1", categoryId: "k", name: "Pongal", price: 5000, available: false, stock: 0, sold: 0 } as Item;
  const today = istDay(NOW);
  const put = (o: Order) => (w.orders[o.id] = o);
  put(order("s1", at(today, "08:10")));
  put(order("s1", at(today, "08:20"), { platformFee: 300, total: 12300, source: "app" }));
  put(order("s1", at(today, "09:00"), { lines: [{ itemId: "i2", name: "Filter coffee", qty: 3, price: 2500 }], total: 7500, method: "CASH" }));
  put(order("s1", at(today, "09:30"), { status: "CANCELLED", cancelReason: "Customer changed plans" }));
  put(order("s1", at(today, "17:50"), { status: "NEW", pay: "PENDING", customer: "Ravi" }));
  for (const o of Object.values(w.orders)) {
    if (o.pay !== "COMPLETED") continue;
    w.payments[`p_${o.id}`] = { id: `p_${o.id}`, shopId: "s1", orderId: o.id, token: o.token, amount: o.total, method: o.method, status: "COMPLETED", ref: "", payer: "", at: o.createdAt + 60_000 } as Payment;
  }
  // Earlier days from the server's day totals: the last two weeks, every day 10 orders and ₹1,000.
  for (let back = 1; back <= 20; back++) {
    const day = istDay(NOW - back * DAY);
    const stat: DayStat = { shopId: "s1", day, orders: 10, sales: 100000, topItem: "Masala dosa", soldOutAt: null, hours: Array.from({ length: 24 }, (_, h) => (h === 8 ? 6 : h === 9 ? 4 : 0)), cancelled: back === 2 ? 1 : 0, cancelledSales: back === 2 ? 12000 : 0, customers: 9, discount: 0, offerOrders: 0, rated: 1, stars: 4, items: [["Masala dosa", 20, 100000]], paid: { UPI: 60000, CASH: 40000 } };
    w.history.push(stat);
  }
  w.customers.c9 = { id: "c9", shopId: "s1", name: "New one", phone: "9000000009", updates: true, offers: true, orders: 1, spent: 12000, firstAt: at(today, "08:10"), lastAt: at(today, "08:10") } as Customer;
  return w;
}

const scope = (w: World) => ({ world: w, shopId: "s1", now: NOW });
const ask = (q: string, w = world()) => answerQuestion(q, scope(w));

test("periods cover the right days, weeks from Monday, in India time", () => {
  assert.deepEqual(spanOf("today", NOW), { from: "2026-12-13", to: "2026-12-13", head: "Today", words: "today", live: true });
  assert.equal(spanOf("week", NOW).from, "2026-12-07", "Sunday belongs to the week that began on Monday 7th");
  assert.deepEqual([spanOf("lastWeek", NOW).from, spanOf("lastWeek", NOW).to], ["2026-11-30", "2026-12-06"]);
  assert.deepEqual([spanOf("last7", NOW).from, spanOf("last7", NOW).to], ["2026-12-07", "2026-12-13"]);
  assert.deepEqual([spanOf("month", NOW).from, spanOf("lastMonth", NOW).from, spanOf("lastMonth", NOW).to], ["2026-12-01", "2026-11-01", "2026-11-30"]);
  const monday = Date.parse("2026-12-14T00:10:00+05:30"); // Monday 14th, just after midnight
  assert.equal(spanOf("week", monday).from, "2026-12-14");
  assert.deepEqual([spanOf("lastWeek", monday).from, spanOf("lastWeek", monday).to], ["2026-12-07", "2026-12-13"]);
  assert.equal(spanOf("yesterday", Date.parse("2026-12-01T00:30:00+05:30")).from, "2026-11-30", "after midnight in India, yesterday is the last day of last month");
});

test("sales today: the shop's own money, live, without the handling fee or cancelled orders", () => {
  const a = ask("how much did i sell today");
  assert.equal(a.title, "Sales today");
  assert.match(a.text, new RegExp(`^Sales today: ${inr(12000 + 12000 + 7500 + 12000).replace("₹", "₹")} from 4 orders so far\\.`));
  assert.match(a.text, /1 cancelled order \(₹120\) not counted/);
});

test("earlier days come from the day totals: last week, last month, and the week before compared", () => {
  const w = ask("sales last week");
  assert.match(w.text, /^Sales last week \(Monday 30 Nov to 6 Dec\): ₹7,000 from 70 orders\. The same as the week before\./);
  assert.doesNotMatch(w.text, /Best day/, "no best and slowest day when every day was the same");
  const m = ask("pichle mahine ki kamai");
  assert.equal(m.period, "lastMonth");
  // November: the 20 days back reach 23 November, so 8 days of ₹1,000.
  assert.match(m.text, /^Sales last month \(November\): ₹8,000 from 80 orders\./);
  const y = ask("నిన్న ఎన్ని ఆర్డర్లు వచ్చాయి");
  assert.equal(y.text, "Orders yesterday, Saturday 12 Dec: 10");
  const two = ask("sales on the last 7 days");
  assert.match(two.text, /^Sales in the last 7 days \(7 Dec to today\): ₹6,435 from 64 orders\. 2 cancelled orders \(₹240\) not counted\./, "one cancelled earlier (day totals), one today (live)");
});

test("every business is counted in its own words", () => {
  assert.match(ask("how many orders today").text, /^Orders today: 4 so far\./);
  assert.match(ask("how many orders today", world("clinic")).text, /^Patients today: 4 so far\./);
  assert.match(ask("how many orders today", world("salon")).text, /^Visits today: 4 so far\./);
  assert.equal(ask("my rating this month", world("clinic")).kind, "none");
});

test("money received splits by how it was paid", () => {
  const a = ask("UPI vs cash today");
  assert.equal(a.text, "Money received today: ₹438, ₹363 by UPI and ₹75 by cash. Refunds are taken out; payments count on the day they came in.".replace("₹438", inr(12000 + 12300 + 7500 + 12000)).replace("₹363", inr(12000 + 12300 + 12000)));
});

test("who hasn't paid, what is waiting, what is running low", () => {
  assert.match(ask("who hasn't paid").text, /^1 order is not paid yet, ₹120 in all: #\d+ Ravi ₹120 \(today\)\. This covers the last 14 days\.$/);
  assert.match(ask("any new orders").text, /^1 order waiting for you to accept: #\d+$/);
  const s = ask("what's running out");
  assert.match(s.text, /Running low: Filter coffee, 3 left\./);
  assert.match(s.text, /Marked sold out: Pongal\./);
});

test("unpaid in Telugu or Hindi counts the same orders, for the same days, as the English answer", () => {
  const w = world();
  w.orders.old = order("s1", at("2026-12-12", "12:00"), { pay: "PENDING", total: 5000, customer: "Asha" });
  const today = answerFor({ topic: "unpaid", period: "today", script: "hi" }, scope(w));
  assert.match(today.text, /^1 order is not paid yet today, ₹120 in all/);
  assert.equal(today.local, `आज बाकी भुगतान: 1 ऑर्डर, ${inr(12000)}`, "yesterday's unpaid order isn't today's");
  const all = answerFor({ topic: "unpaid", period: null, script: "te" }, scope(w));
  assert.match(all.text, /^2 orders are not paid yet, ₹170 in all/);
  assert.equal(all.local, `ఇంకా చెల్లించనివి: 2 ఆర్డర్లు, ${inr(17000)}`);
});

test("for days older than the device holds, unpaid and bookings say so instead of all paid or none", () => {
  // Five days on, November is wholly older than the 14 days of finished orders a device holds.
  const later = { world: world(), shopId: "s1", now: NOW + 5 * DAY };
  const gone = answerFor({ topic: "unpaid", period: "lastMonth", script: "hi" }, later);
  assert.equal(gone.text, "I can't check orders last month (November): this device keeps 14 days of orders, from 5 Dec");
  assert.equal(gone.kind, "none");
  assert.equal(gone.local, undefined, "no figure in Hindi that could read as none unpaid");
  // Today, the last of November is still held.
  const edge = answerFor({ topic: "unpaid", period: "lastMonth", script: "latin" }, scope(world()));
  assert.equal(edge.text, "Every order on 30 Nov is paid; this device keeps 14 days of orders, so I can't check the days before that");
  const w = world();
  w.orders.old = order("s1", at("2026-12-01", "12:00"), { pay: "PENDING", total: 5000, customer: "Asha" });
  const some = answerFor({ topic: "unpaid", period: "month", script: "latin" }, { world: w, shopId: "s1", now: NOW + 5 * DAY });
  assert.match(some.text, /^2 orders are not paid yet this month \(1 Dec to today\), ₹170 in all: .*Asha ₹50 \(1 Dec\)\. This device keeps 14 days of orders, from 5 Dec, so older unpaid ones may be missing\.$/);
  assert.equal(answerFor({ topic: "unpaid", period: "month", script: "hi" }, { world: w, shopId: "s1", now: NOW + 5 * DAY }).local, undefined, "no Hindi figure that leaves out the missing days");
  assert.equal(answerFor({ topic: "unpaid", period: "week", script: "latin" }, scope(w)).text.includes("14 days"), false, "a span the device holds whole needs no note");
  const salon = { world: world("salon"), shopId: "s1", now: NOW + 5 * DAY };
  const b = answerFor({ topic: "bookings", period: "lastMonth", script: "latin" }, salon);
  assert.equal(b.text, "I can't count bookings last month (November): this device keeps 14 days of bookings, from 5 Dec");
  assert.equal(b.kind, "none");
});

test("a forecast for the week asked in Telugu or Hindi gives the same seven-day range", () => {
  for (const script of ["hi", "te"] as const) {
    const a = answerFor({ topic: "forecast", period: "week", script }, scope(world()));
    const [, low, high] = a.text.match(/^Next 7 days: ([\d,]+) to ([\d,]+) orders in all/) ?? [];
    assert.ok(low && high, a.text);
    assert.equal(a.local, script === "hi" ? `अगले 7 दिन अनुमान: ${low} से ${high} ऑर्डर` : `వచ్చే 7 రోజులు అంచనా: ${low} నుండి ${high} ఆర్డర్లు`);
  }
});

test("best sellers count quantity, and name the money maker when it differs", () => {
  const a = ask("best selling item today");
  assert.equal(a.text, "Most sold today: Masala dosa, 6 sold for ₹360; and Filter coffee, 3 sold for ₹75");
  const w = world();
  w.orders.big = order("s1", at("2026-12-13", "10:00"), { lines: [{ itemId: "i2", name: "Filter coffee", qty: 10, price: 2500 }], total: 25000 });
  assert.match(ask("best selling item today", w).text, /^Most sold today: Filter coffee, 13 sold for ₹325; and Masala dosa, 6 sold for ₹360\. Masala dosa brought in the most money, ₹360\.$/);
  assert.match(ask("how many visits this week", world("salon")).text, /^Visits this week/);
});

test("forecasts are ranges and say so", () => {
  const a = ask("how many orders will come tomorrow");
  assert.equal(a.kind, "forecast");
  assert.match(a.text, /^Tomorrow, Monday, I expect \d+ to \d+ orders/);
  assert.match(a.text, /not a promise/);
});

test("every topic and period answers on a shop with no orders at all, without a made-up number", () => {
  const topics: Topic[] = ["sales", "orders", "average", "forecast", "prep", "stock", "busy", "best", "worst", "regulars", "customers", "price", "unpaid", "payments", "waiting", "cancelled", "ratings", "offers", "bookings", "grow"];
  const periods: (Period | null)[] = [null, "today", "yesterday", "tomorrow", "week", "lastWeek", "last7", "month", "lastMonth"];
  for (const kind of ["tiffin", "kitchen", "bakery", "kirana", "salon", "clinic"] as const) {
    const w = emptyWorld();
    w.shops.s1 = { id: "s1", name: "Empty", kind } as Shop;
    for (const topic of topics)
      for (const period of periods) {
        const a = answerFor({ topic, period, script: "latin" }, scope(w));
        assert.ok(a.title && a.text, `${kind} ${topic} ${period}`);
        assert.doesNotMatch(a.text, /!|NaN|undefined|Infinity|null/, `${kind} ${topic} ${period}: ${a.text}`);
        assert.doesNotMatch(a.text, /₹[1-9]/, `${kind} ${topic} ${period} has money it can't have: ${a.text}`);
      }
  }
});

test("questions it can't place get none, and each business gets questions that always answer", () => {
  assert.equal(ask("how do I print a bill").kind, "none");
  for (const kind of ["tiffin", "kirana", "salon", "clinic"] as const)
    for (const q of suggestions(kind)) assert.notEqual(answerQuestion(q, scope(world(kind))).kind, "none", `${kind}: ${q}`);
});

test("a question in Telugu or Hindi gets its main figure in that language, from the same numbers", () => {
  const te = ask("ఈరోజు అమ్మకాలు ఎంత?");
  assert.equal(te.local, `ఈరోజు అమ్మకాలు: ${inr(43500)}, 4 ఆర్డర్లు`);
  assert.match(te.text, new RegExp(`^Sales today: ${inr(43500)} from 4 orders`));
  assert.equal(ask("आज कितने ऑर्डर आए").local, "आज ऑर्डर: 4");
  assert.equal(ask("how much did i sell today").local, undefined, "English questions need no second line");
});

