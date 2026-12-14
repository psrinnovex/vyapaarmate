import { emptyWorld, istDay, type Customer, type DayStat, type Item, type Order, type Shop, type World } from "@shared/sync/model";
import { seedWorld } from "@shared/sync/seed";
import {
  accuracy,
  awayRegulars,
  backMessage,
  bestOffer,
  backtest,
  chartHours,
  clinicDay,
  dayCompare,
  forecastDay,
  fullPerson,
  heatmap,
  hourly,
  lastWeek,
  morningCap,
  niceRange,
  pastDays,
  prepPlan,
  priceTip,
  readyBy,
  rush,
  rushWords,
  salonWeek,
  soldOutWords,
  unsureBookings,
  type Day,
} from "./engine";
import { addDays, weekdayOf } from "./words";
import { SALON_PEOPLE } from "@/screens/business/service-rules";

const MIN = 60_000;
const DAY = 86_400_000;
/** Tuesday 1 December 2026, 11 am in India. */
const NOW = Date.parse("2026-12-01T11:00:00+05:30");
const TODAY = "2026-12-01";

function shop(kind: Shop["kind"] = "tiffin"): Shop {
  return { id: "s1", slug: "s1", name: "Test Tiffins", local: "", script: "te", kind, tagline: "", area: "", city: "", state: "", phone: "", upi: "", hours: "", open: true, status: "APPROVED", plan: "PRO", owner: "", legalName: "", address: "", gstin: "", fssai: "", gstBps: 0, prepMinutes: 15, delivery: false, deliveryFee: 0, createdAt: 0, reviewNote: "" };
}

/** A breakfast curve: most orders at 8 and 9 am. */
const curve = (orders: number) => {
  const hours = Array.from({ length: 24 }, () => 0);
  const w: Record<number, number> = { 6: 0.05, 7: 0.15, 8: 0.3, 9: 0.25, 10: 0.15, 11: 0.1 };
  for (const [h, f] of Object.entries(w)) hours[Number(h)] = Math.round(orders * f);
  return hours;
};

function stat(day: string, orders: number, extra: Partial<DayStat> = {}): DayStat {
  return { shopId: "s1", day, orders, sales: orders * 10000, topItem: "Dosa", soldOutAt: null, hours: curve(orders), ...extra };
}

function world(stats: DayStat[] = [], kind: Shop["kind"] = "tiffin"): World {
  const w = emptyWorld();
  w.shops.s1 = shop(kind);
  w.history = stats;
  return w;
}

const item = (id: string, name: string, price: number, stock: number | null = null, sold = 0): Item => ({ id, shopId: "s1", categoryId: "k", name, price, available: true, stock, sold });

let seq = 0;
function order(at: number, lines: [Item, number][], extra: Partial<Order> = {}): Order {
  seq += 1;
  const subtotal = lines.reduce((s, [i, q]) => s + i.price * q, 0);
  return {
    id: `o${seq}`, shopId: "s1", token: 100 + seq, publicToken: `t${seq}`, customerId: "c1", customer: "Ravi Teja", phone: "9000000001", type: "PICKUP",
    lines: lines.map(([i, q]) => ({ itemId: i.id, name: i.name, qty: q, price: i.price })), subtotal, discount: 0, gst: 0, deliveryFee: 0, total: subtotal, offerCode: "",
    status: "DELIVERED", pay: "COMPLETED", method: "UPI", note: "", slot: null, steps: [], cancelReason: "", createdAt: at, updatedAt: at, ...extra,
  };
}

/** Two weeks of days: weekdays 50 orders (Tue 46), Saturdays 70, Sundays 64. */
function twoWeeks() {
  const stats: DayStat[] = [];
  for (let k = 14; k >= 1; k--) {
    const day = addDays(TODAY, -k);
    const wd = weekdayOf(day);
    stats.push(stat(day, wd === 6 ? 70 : wd === 0 ? 64 : wd === 2 ? 46 : 50));
  }
  return stats;
}

describe("earlier days", () => {
  it("takes the day totals before today, and builds days from orders the totals don't cover", () => {
    const w = world([stat("2026-11-29", 40), stat(TODAY, 99)]);
    const dosa = item("i1", "Dosa", 6000);
    w.items.i1 = dosa;
    const a = order(NOW - DAY, [[dosa, 2]]);
    const b = order(NOW - DAY + 5 * MIN, [[dosa, 1]], { status: "CANCELLED" });
    const c = order(NOW - DAY, [[dosa, 1]]);
    const old = order(NOW - 2 * DAY, [[dosa, 1]]);
    w.orders[old.id] = old;
    for (const o of [a, b, c]) w.orders[o.id] = o;
    const days = pastDays({ world: w, shopId: "s1", now: NOW });
    expect(days.map((d) => [d.day, d.orders])).toEqual([
      ["2026-11-29", 40],
      ["2026-11-30", 2],
    ]);
    expect(days[1].sales).toBe(18000);
    expect(days[1].hours[11]).toBe(2);
  });

  it("forgets what came before `since`", () => {
    const w = world(twoWeeks());
    expect(pastDays({ world: w, shopId: "s1", now: NOW, since: Date.parse("2026-11-28T00:00:00+05:30") }).map((d) => d.day)).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
  });
});

describe("forecasts", () => {
  const days = pastDays({ world: world(twoWeeks()), shopId: "s1", now: NOW });

  it("leans on the same weekday when there are two, and rounds the range in fives", () => {
    const sat = forecastDay(days, "2026-12-05")!;
    expect(sat.basis).toBe("weekday");
    expect(sat.mid).toBe(70);
    expect(sat.low).toBeLessThanOrEqual(70 * 0.92);
    expect(sat.high).toBeGreaterThanOrEqual(70 * 1.08);
    expect(sat.low % 5).toBe(0);
    expect(sat.high % 5).toBe(0);
    // Money from the average bill (₹100), in steps of ₹500 for big days.
    expect(sat.sales.low % 50000).toBe(0);
    expect(sat.sales.low).toBeLessThanOrEqual(sat.low * 10000);
  });

  it("falls back to weekends or weekdays with one week, and says nothing under three days", () => {
    const week = days.slice(-7);
    expect(forecastDay(week, "2026-12-05")!.basis).toBe("weekend");
    expect(forecastDay(week, "2026-12-02")!.basis).toBe("weekdays");
    expect(forecastDay(days.slice(-2), TODAY)).toBeNull();
  });

  it("compares the day with the weekdays in words", () => {
    expect(dayCompare(days, "2026-12-05")).toBe("Saturdays run about 42% above your weekdays.");
    expect(dayCompare(days, TODAY)).toBe("Tuesdays run about 8% below your other weekdays.");
    expect(dayCompare(days.slice(-7), "2026-12-05")).toBe("Last Saturday ran about 42% above your weekdays.");
  });

  it("checks each earlier day against the forecast it would have had", () => {
    const checks = backtest(days);
    expect(checks.length).toBe(14 - 3);
    const a = accuracy(checks);
    expect(a.n).toBe(checks.length);
    expect(a.inside).toBeGreaterThan(checks.length / 2);
    expect(a.naiveKind).toBe("day");
    const week2 = backtest([...days, ...pastDays({ world: world(twoWeeks().map((s) => ({ ...s, day: addDays(s.day, -14) }))), shopId: "s1", now: NOW })].sort((x, y) => (x.day < y.day ? -1 : 1)));
    expect(accuracy(week2.slice(-7)).naiveKind).toBe("week");
  });

  it("rounds small ranges in ones and never gives an empty range", () => {
    expect(niceRange(3.4, 5.2, 4.3)).toEqual({ low: 3, high: 6, mid: 4 });
    expect(niceRange(0, 0, 0)).toEqual({ low: 0, high: 1, mid: 0 });
    expect(niceRange(95.2, 113.1, 104)).toEqual({ low: 95, high: 115, mid: 104 });
  });
});

describe("hours", () => {
  const days = pastDays({ world: world(twoWeeks()), shopId: "s1", now: NOW });
  it("finds the rush, the chart window and when to be ready", () => {
    const avg = hourly(days, 6);
    const r = rush(avg)!;
    expect([r.start, r.end]).toEqual([8, 10]);
    expect(rushWords(r)).toBe("2 on the counter 8 to 10 am");
    expect(chartHours(avg)).toEqual([6, 7, 8, 9, 10, 11]);
    expect(readyBy(avg, chartHours(avg))).toBe(7);
    expect(rush(Array.from({ length: 24 }, () => 0))).toBeNull();
  });

  it("lays out busy hours by weekday starting today", () => {
    const h = heatmap(days, 2);
    expect(h.weekdays).toEqual([2, 3, 4, 5, 6, 0, 1]);
    expect(h.hours).toEqual([6, 7, 8, 9, 10, 11]);
    expect(h.peak).toEqual({ weekday: 6, hour: 8, v: 21 });
  });
});

describe("items and tips", () => {
  function shopWithOrders() {
    const w = world(twoWeeks());
    const dosa = item("i1", "Masala dosa", 6000, 12, 40);
    const coffee = item("i2", "Filter coffee", 2500);
    const vada = item("i3", "Medu vada", 3000);
    Object.assign(w.items, { i1: dosa, i2: coffee, i3: vada });
    for (let n = 0; n < 20; n++) {
      const lines: [Item, number][] = [[coffee, 1]];
      if (n % 2 === 0) lines.push([dosa, 1]);
      if (n % 5 === 0) lines.push([vada, 2]);
      const o = order(NOW - n * 10 * MIN, lines);
      w.orders[o.id] = o;
    }
    w.history[w.history.length - 1].soldOutAt = "10:50 am";
    return w;
  }

  it("sizes the morning plan from each item's share of orders", () => {
    const w = shopWithOrders();
    const scope = { world: w, shopId: "s1", now: NOW };
    const days = pastDays(scope);
    const f = forecastDay(days, TODAY)!;
    const plan = prepPlan(scope, days, f);
    expect(plan.map((p) => p.name)).toEqual(["Filter coffee", "Masala dosa", "Medu vada"]);
    expect(plan[0].unit).toBe("cups");
    expect(plan[0].reason).toBe("10 in 10 orders have it");
    expect(plan[1].reason).toBe("Sold out by 10:50 am on 1 of the last 14 days");
    expect(plan[1].low).toBeLessThanOrEqual(f.low / 2);
    expect(plan[1].suggested % 5).toBe(0);
    expect(prepPlan({ ...scope, world: world(twoWeeks()) }, days, f)).toEqual([]);
  });

  it("suggests a small price test for the item most orders have", () => {
    const w = shopWithOrders();
    const scope = { world: w, shopId: "s1", now: NOW };
    const tip = priceTip(scope, pastDays(scope))!;
    expect(tip.name).toBe("Filter coffee");
    expect([tip.from, tip.to]).toEqual([2500, 3000]);
    expect(tip.gainLow).toBeGreaterThan(0);
    expect(tip.gainHigh).toBeGreaterThan(tip.gainLow);
    expect(tip.gainLow % 10000).toBe(0);
    expect(priceTip({ ...scope, world: world(twoWeeks()) }, pastDays(scope))).toBeNull();
  });

  it("words sell-outs", () => {
    const d = (soldOutAt: string | null) => ({ soldOutAt }) as Day;
    expect(soldOutWords([d(null)])).toBe("No");
    expect(soldOutWords([d("10:15 am"), d(null)])).toBe("Once, 10:15 am");
    expect(soldOutWords([d("10:15 am"), d("11:10 am")])).toBe("2 times, last 11:10 am");
  });
});

describe("regulars", () => {
  const customer = (id: string, name: string, offers: boolean, lastDaysAgo: number, orders = 6): Customer => ({
    id, shopId: "s1", name, phone: "9000000001", updates: true, offers, orders, spent: orders * 10000, firstAt: NOW - 60 * DAY, lastAt: NOW - lastDaysAgo * DAY,
  });

  it("lists who agreed to offers and hasn't come for a week, with their usual order", () => {
    const w = world();
    const idli = item("i1", "Idli (2)", 4000);
    const coffee = item("i2", "Filter coffee", 2500);
    w.items.i1 = idli;
    w.items.i2 = coffee;
    Object.assign(w.customers, { c1: customer("c1", "Ravi Teja", true, 10), c2: customer("c2", "Swathi", true, 3), c3: customer("c3", "Anil Reddy", false, 12), c4: customer("c4", "Fathima Begum", true, 40, 2) });
    const a = order(NOW - 10 * DAY, [[idli, 2], [coffee, 2]]);
    const b = order(NOW - 17 * DAY, [[idli, 1], [coffee, 1]]);
    w.orders[a.id] = a;
    w.orders[b.id] = b;
    const away = awayRegulars({ world: w, shopId: "s1", now: NOW });
    expect(away.agreed.map((r) => r.customer.name)).toEqual(["Ravi Teja", "Fathima Begum"]);
    expect(away.others).toBe(1);
    expect(away.agreed[0].usual).toBe("idli (2) and filter coffee");
    expect(away.agreed[0].sub).toBe("Last came 21 Nov. Usually idli (2) and filter coffee, mornings");
    expect(away.agreed[0].chance).toBe("may");
    expect(away.agreed[1].sub).toBe("Last came 22 Oct. 2 visits so far");
    expect(away.agreed[1].chance).toBe("low");
    // A note sent this week: not suggested again until a week has passed.
    w.messages.m1 = { id: "m1", shopId: "s1", customerId: "c1", orderId: null, kind: "reminder", text: "", status: "SENT", at: NOW - 2 * DAY };
    const after = awayRegulars({ world: w, shopId: "s1", now: NOW });
    expect(after.agreed.map((r) => r.customer.name)).toEqual(["Fathima Begum"]);
    expect([after.others, after.reminded]).toEqual([1, 1]);
    expect(awayRegulars({ world: w, shopId: "s1", now: NOW + 6 * DAY }).reminded).toBe(0);
  });

  it("suggests only an offer customers can use today", () => {
    const w = world();
    const base = { shopId: "s1", title: "", percent: 10, minOrder: 0, active: true };
    w.offers = {
      a: { ...base, id: "a", code: "OLD20", uses: 40, ends: "2026-11-30" },
      b: { ...base, id: "b", code: "XMAS", uses: 30, starts: "2026-12-24" },
      c: { ...base, id: "c", code: "TIFFIN10", uses: 3 },
    };
    expect(bestOffer(w, "s1", NOW)?.code).toBe("TIFFIN10");
    w.offers.c.active = false;
    expect(bestOffer(w, "s1", NOW)).toBeNull();
  });

  it("writes the note with the shop's offer only when there is one", () => {
    expect(backMessage({ first: "Ravi", usual: "idli and coffee" }, { id: "f", shopId: "s1", code: "TIFFIN10", title: "", percent: 10, minOrder: 0, active: true, uses: 3 })).toBe(
      "We haven't seen you in a while, Ravi. Your idli and coffee are ready when you are: 10% off with TIFFIN10."
    );
    expect(
      backMessage({ first: "Ravi", usual: null }, { id: "g", shopId: "s1", code: "SAVE50", title: "", percent: 0, rupees: 5000, minOrder: 30000, ends: "2026-12-20", active: true, uses: 0 })
    ).toBe("We haven't seen you in a while, Ravi. We're ready when you are: ₹50 off orders of ₹300 or more with SAVE50, until 20 Dec.");
    expect(backMessage({ first: "Swathi", usual: "ghee podi dosa" }, null)).toBe("We haven't seen you in a while, Swathi. Your ghee podi dosa is ready when you are.");
    expect(backMessage({ first: "Ali", usual: null }, null)).toBe("We haven't seen you in a while, Ali. We're ready when you are.");
  });
});

describe("weeks", () => {
  it("compares the last 7 days with the 7 before only when both are whole", () => {
    const days = pastDays({ world: world(twoWeeks()), shopId: "s1", now: NOW });
    const w = lastWeek(days, NOW);
    expect([w.from, w.to]).toEqual(["2026-11-24", "2026-11-30"]);
    expect(w.orders).toBe(50 * 4 + 46 + 70 + 64);
    expect(w.prev).toEqual({ orders: w.orders, sales: w.sales });
    expect(lastWeek(days.slice(-10), NOW).prev).toBeNull();
  });
});

describe("clinic and salon", () => {
  it("builds the queue's wait from patients per hour", () => {
    const stats = twoWeeks().map((s) => ({ ...s, hours: (() => { const h = Array.from({ length: 24 }, () => 0); h[10] = 10; h[11] = 12; h[12] = 8; h[17] = 6; h[18] = 9; return h; })() }));
    const days = pastDays({ world: world(stats, "clinic"), shopId: "s1", now: NOW });
    const f = { ...forecastDay(days, TODAY)!, mid: 45, high: 50 };
    const hours = clinicDay(days, f, 15);
    expect(hours.map((h) => h.hour)).toEqual([10, 11, 12, 17, 18]);
    expect(hours[0].wait).toBeGreaterThan(0);
    expect(hours[2].wait).toBeGreaterThan(hours[0].wait);
    expect(hours[3].wait).toBeLessThan(hours[2].wait);
    expect(morningCap(hours, f, 15)).toEqual({ cap: 15, until: 13 });
    const quiet = { ...f, mid: 10, high: 12 };
    expect(morningCap(clinicDay(days, quiet, 15), quiet, 15)).toBeNull();
  });

  it("shows the week's bookings, who is full and which bookings may not turn up", () => {
    const w = world(twoWeeks(), "salon");
    const cut = item("i1", "Haircut", 30000);
    cut.minutes = 600;
    w.items.i1 = cut;
    const sat = Date.parse("2026-12-05T11:00:00+05:30");
    const o = order(NOW - DAY, [[cut, 1]], { slot: sat, status: "ACCEPTED", customerId: "new" });
    w.orders[o.id] = o;
    const scope = { world: w, shopId: "s1", now: NOW };
    const week = salonWeek(scope, pastDays(scope), TODAY);
    expect(week).toHaveLength(7);
    expect(week[4]).toMatchObject({ day: "2026-12-05", booked: 1 });
    expect(Math.max(...week.map((d) => d.bookedPart + d.likelyPart))).toBeLessThanOrEqual(1);
    const salon = { people: SALON_PEOPLE, assigned: { [o.id]: "meena" }, notes: {} };
    expect(fullPerson(w, "s1", salon, "2026-12-05")).toMatchObject({ person: { id: "meena" }, free: { person: { id: "ravi" } } });
    expect(fullPerson(w, "s1", salon, "2026-12-06")).toBeNull();
    expect(unsureBookings(scope).map((x) => x.id)).toEqual([]);
    const early = order(NOW - 6 * DAY, [[cut, 1]], { slot: sat, status: "NEW", customerId: "new" });
    w.orders[early.id] = early;
    expect(unsureBookings(scope).map((x) => x.id)).toEqual([early.id]);
  });
});

describe("the demo shop", () => {
  it("gives every Mitra number from the seeded world without throwing", () => {
    const now = NOW;
    const w = seedWorld(now);
    const scope = { world: w, shopId: "s_sai", now };
    const days = pastDays(scope);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.day < istDay(now))).toBe(true);
    const f = forecastDay(days, istDay(now));
    expect(f).not.toBeNull();
    expect(prepPlan(scope, days, f).length).toBeGreaterThan(0);
    expect(backtest(days).length).toBe(4);
  });
});
