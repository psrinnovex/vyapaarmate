import { emptyWorld, IST_OFFSET_MS, type Customer, type Order, type Payment, type World } from "@shared/sync/model";
import {
  billNumbers,
  billsOf,
  buildNotes,
  campaignErrors,
  cashWords,
  clock12,
  closeDaySummary,
  csvText,
  customerStats,
  gstSummary,
  itemErrors,
  matchCustomer,
  moveId,
  offerErrors,
  offerFields,
  offerPreview,
  paymentIssues,
  reportSeries,
  rupeesText,
  sectionError,
  toPaise,
} from "./ops";

// 26 Nov 2026, 1 pm in India.
const NOW = Date.UTC(2026, 10, 26, 13, 0) - IST_OFFSET_MS;
const SHOP = "s_test";

function order(id: string, patch: Partial<Order> = {}): Order {
  return {
    id,
    shopId: SHOP,
    token: 101,
    publicToken: id,
    customerId: "c1",
    customer: "Kavya Rao",
    phone: "9876543210",
    type: "PICKUP",
    lines: [{ itemId: "i1", name: "Masala dosa", qty: 2, price: 8000 }],
    subtotal: 16000,
    discount: 0,
    gst: 800,
    deliveryFee: 0,
    total: 16800,
    offerCode: "",
    status: "NEW",
    pay: "PENDING",
    method: "UPI",
    note: "",
    slot: null,
    steps: [],
    cancelReason: "",
    createdAt: NOW - 30 * 60_000,
    updatedAt: NOW - 30 * 60_000,
    ...patch,
  };
}

function world(orders: Order[], payments: Payment[] = [], customers: Customer[] = []): World {
  const w = emptyWorld();
  w.shops[SHOP] = { id: SHOP, name: "Sri Sai Tiffins", gstBps: 500 } as World["shops"][string];
  for (const o of orders) w.orders[o.id] = o;
  for (const p of payments) w.payments[p.id] = p;
  for (const c of customers) w.customers[c.id] = c;
  return w;
}

const paid = (id: string, orderId: string, amount: number, method: "UPI" | "CASH", at = NOW - 60_000): Payment => ({ id, shopId: SHOP, orderId, token: 101, amount, method, status: "COMPLETED", ref: "", payer: "Kavya", at });

describe("money words", () => {
  it("reads rupees as people type them", () => {
    expect(toPaise("80")).toBe(8000);
    expect(toPaise("₹1,240.5")).toBe(124050);
    expect(toPaise("12.345")).toBeNull();
    expect(rupeesText(13125)).toBe("131.25");
    expect(rupeesText(8000)).toBe("80");
  });
});

describe("item editor checks", () => {
  const base = { name: "Masala dosa", local: "", price: "80", stock: "", hsn: "996331" };
  it("passes a good item", () => expect(itemErrors(base, [], null)).toEqual({}));
  it("catches duplicates, bad prices, stock and codes", () => {
    const e = itemErrors({ ...base, price: "0.5", stock: "1.5", hsn: "12" }, [{ id: "i2", name: "masala dosa" }], null);
    expect(e.name).toBe("Masala dosa is already on your menu");
    expect(e.price).toMatch(/between ₹1/);
    expect(e.stock).toBeDefined();
    expect(e.hsn).toBeDefined();
  });
  it("lets an item keep its own name", () => expect(itemErrors(base, [{ id: "i1", name: "Masala dosa" }], "i1").name).toBeUndefined());
});

describe("sections", () => {
  it("checks names and moves ids", () => {
    expect(sectionError("x", [])).toMatch(/Name the category/);
    expect(sectionError("Dosas", ["dosas"])).toBe("Dosas is already a category");
    expect(moveId(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]);
    expect(moveId(["a", "b"], "a", -1)).toEqual(["a", "b"]);
  });
});

describe("payments to check", () => {
  it("lists UPI nobody confirmed; demo examples only in the demo", () => {
    const w = world([order("o1"), order("o2", { method: "CASH" }), order("o3", { status: "DELIVERED", pay: "COMPLETED" })]);
    const real = paymentIssues(w, SHOP, NOW, false);
    expect(real.map((i) => i.kind)).toEqual(["wait"]);
    expect(paymentIssues(w, SHOP, NOW, true).map((i) => i.kind).sort()).toEqual(["orphan", "twice", "wait"]);
  });
});

describe("bills", () => {
  it("shows each bill's own number from the financial year's series, and what kind of bill it is", () => {
    expect(billNumbers({ billSeq: { fy: "26-27", n: 41 }, creditSeq: undefined }, NOW)).toEqual({ series: "26-27/", next: "26-27/42", nextCredit: "CN26-27/1", fy: "26-27" });
    const orders = [order("a", { pay: "COMPLETED", billNo: "26-27/7" }), order("b", { pay: "REFUNDED", billNo: "26-27/6", creditNo: "CN26-27/1", createdAt: NOW - 10 * 60_000 })];
    const bills = billsOf(orders, [paid("p1", "a", 16800, "UPI")], { gstin: "37ABCDE1234F1ZZ" });
    expect(bills.map((b) => b.no).sort()).toEqual(["26-27/6", "26-27/7", "CN26-27/1"]);
    expect(bills.find((b) => b.no === "26-27/7")?.type).toBe(orders[0].gst > 0 ? "Tax invoice" : "Bill of supply");
    expect(billsOf(orders, [], { gstin: "" }).find((b) => b.no === "26-27/7")?.type).toBe("Bill");
    const sum = gstSummary(bills);
    expect(sum.taxable).toBe(32000);
    expect(sum.cgst + sum.sgst).toBe(1600);
    expect(sum.credits).toBe(16800);
  });
});

describe("customers", () => {
  const c = (id: string, patch: Partial<Customer>): Customer => ({ id, shopId: SHOP, name: "Anil Reddy", phone: "9000001003", updates: true, offers: false, orders: 1, spent: 0, firstAt: NOW, lastAt: NOW, ...patch });
  it("counts regulars, gone and offers", () => {
    const list = [c("1", { orders: 5 }), c("2", { lastAt: NOW - 50 * 86_400_000 }), c("3", { offers: true })];
    expect(customerStats(list, NOW)).toEqual({ all: 3, regular: 1, gone: 1, offers: 1 });
  });
  it("matches by name or phone digits", () => {
    expect(matchCustomer(c("1", {}), "anil")).toBe(true);
    expect(matchCustomer(c("1", {}), "1003")).toBe(true);
    expect(matchCustomer(c("1", {}), "kavya")).toBe(false);
  });
});

describe("offers", () => {
  const form = { code: "SAT15", kind: 0, discount: "15", min: "200", starts: "2026-11-28", ends: "2026-11-28", per: "1" };
  it("accepts the board's offer and previews it", () => {
    expect(offerErrors(form, [], "2026-11-26")).toEqual({});
    const p = offerPreview(form, "2026-11-26");
    expect(p.headline).toBe("15% off orders of ₹200 or more, on 28 Nov, once per customer.");
    expect(p.pays).toBe(204);
  });
  it("sends rupee offers, days and the limit to the shop, as the checkout keeps them", () => {
    expect(offerFields({ ...form, kind: 1, discount: "50", min: "300", ends: "2026-12-05", per: "0" })).toEqual({
      percent: 0,
      rupees: 5000,
      minOrder: 30000,
      starts: "2026-11-28",
      ends: "2026-12-05",
      perCustomer: 0,
    });
    expect(offerPreview({ ...form, kind: 1, discount: "50", min: "300", ends: "2026-12-05", per: "0" }, "2026-11-30").headline).toBe("₹50 off orders of ₹300 or more, until 5 Dec.");
    expect(offerErrors({ ...form, per: "21" }, [], "2026-11-26").per).toMatch(/1 to 20/);
    expect(offerErrors({ ...form, per: "0" }, [], "2026-11-26").per).toBeUndefined();
  });
  it("refuses taken codes, past days and rupee discounts above the minimum", () => {
    const e = offerErrors({ ...form, code: "sat15", kind: 1, discount: "300", starts: "2026-11-20", ends: "2026-11-19" }, ["SAT15"], "2026-11-26");
    expect(e.code).toMatch(/already exists/);
    expect(e.discount).toMatch(/less than the minimum/);
    expect(e.starts).toBeDefined();
    expect(e.ends).toBeDefined();
  });
});

describe("campaigns", () => {
  it("keeps sending between 7 am and 9 pm", () => {
    const v = { name: "Saturday", words: "Dosa Saturday, 15% off", day: "2026-11-28", time: "06:30" };
    expect(campaignErrors(v, "2026-11-26").time).toMatch(/7 am and 9 pm/);
    expect(campaignErrors({ ...v, time: "07:30" }, "2026-11-26")).toEqual({});
    expect(campaignErrors({ ...v, time: "07:30", day: "2027-01-10" }, "2026-11-26").day).toMatch(/30 days/);
    expect(clock12("07:30")).toBe("7:30 am");
    expect(clock12("13:00")).toBe("1:00 pm");
  });
});

describe("reports and close of day", () => {
  it("builds the week from the day history only", () => {
    const w = world([]);
    w.history = Array.from({ length: 9 }, (_, i) => ({ shopId: SHOP, day: `2026-11-${String(17 + i).padStart(2, "0")}`, orders: 10, sales: 100000, topItem: "Masala dosa", soldOutAt: null, hours: [] }));
    const week = reportSeries(w, SHOP, 1, NOW);
    expect(week.pts).toHaveLength(7);
    expect(week.prev).toEqual({ sales: 200000, orders: 20 });
    expect(reportSeries(w, SHOP, 2, NOW).pts).toHaveLength(9);
  });
  it("sums today's money and compares the counted cash", () => {
    const w = world([order("a", { pay: "COMPLETED" }), order("b", { pay: "COMPLETED", method: "CASH" })], [paid("p1", "a", 16800, "UPI"), paid("p2", "b", 5000, "CASH")]);
    const s = closeDaySummary(w, SHOP, NOW);
    expect(s.total).toBe(21800);
    expect(s.upiTotal).toBe(16800);
    expect(s.cash).toBe(5000);
    expect(s.top).toEqual(["Masala dosa", 4]);
    expect(cashWords(5000, 5000).tone).toBe("ok");
    expect(cashWords(4000, 5000).text).toBe("₹10 short of the ₹50 the app expected");
  });
});

describe("alerts", () => {
  it("shows only alerts with a record behind them, in the demo too", () => {
    const w = world([order("o1")]);
    expect(buildNotes(w, SHOP, NOW).map((n) => n.id)).toEqual(["pay:o1", "new:o1"]);
  });
});

it("writes CSV with quotes", () => {
  expect(csvText([["a", 'b "c"'], [1, 2]])).toBe('﻿"a","b ""c"""\r\n"1","2"');
});
