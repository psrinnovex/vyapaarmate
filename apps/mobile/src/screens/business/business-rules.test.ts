import { emptyWorld, type Order, type SyncEvent, type World } from "@shared/sync/model";
import { receivedWords, ringingOrder, spokenPayment } from "./alerts";
import { billText, cancelReason, changeWords, filterPast, findOrder, matches, pastCsv, pastRows, pastTotals, sentToday, shortStep, stageIndex, stepWords, todaysOrders, waitingCount } from "./orders";
import { bookingState, clinicToken, clock, dayError, daysOf, daysText, feeFromRupees, offRange, queueOf, queueTimesOf, queueTimesText, staffFor, summary, SALON_PEOPLE, type Clinic } from "./service-rules";

const NOW = Date.parse("2026-12-01T06:30:00Z"); // 12:00 pm in India
const H = 3_600_000;

function order(id: string, patch: Partial<Order> = {}): Order {
  return {
    id,
    shopId: "s_sai",
    token: 101,
    publicToken: "t",
    customerId: "c1",
    customer: "Kavya Rao",
    phone: "9000001008",
    type: "PICKUP",
    lines: [{ itemId: "i1", name: "Masala dosa", qty: 2, price: 6000 }],
    subtotal: 12000,
    discount: 0,
    gst: 600,
    deliveryFee: 0,
    total: 12600,
    offerCode: "",
    status: "NEW",
    pay: "PENDING",
    method: "UPI",
    note: "",
    slot: null,
    steps: [{ status: "NEW", at: NOW - H }],
    cancelReason: "",
    createdAt: NOW - H,
    updatedAt: NOW - H,
    ...patch,
  };
}

function world(...orders: Order[]): World {
  const w = emptyWorld();
  for (const o of orders) w.orders[o.id] = o;
  w.items.i1 = { id: "i1", shopId: "s_sai", categoryId: "k1", name: "Masala dosa", price: 6000, available: true, stock: 8, sold: 0 };
  return w;
}

describe("orders board", () => {
  it("finds by token, name or phone", () => {
    const o = order("o1", { token: 142 });
    expect(matches(o, "#142")).toBe(true);
    expect(matches(o, "kavya")).toBe(true);
    expect(matches(o, "1008")).toBe(true);
    expect(matches(o, "ravi")).toBe(false);
  });

  it("lists today's orders newest token first and counts the new ones", () => {
    const w = world(order("a", { token: 101 }), order("b", { token: 103, status: "ACCEPTED" }), order("old", { token: 150, createdAt: NOW - 30 * H }));
    expect(todaysOrders(w, "s_sai", NOW).map((o) => o.id)).toEqual(["b", "a"]);
    expect(waitingCount(w, "s_sai")).toBe(2);
  });

  it("words the next step as the web does", () => {
    expect(stepWords(order("a"), "ACCEPTED")).toBe("Order #101 accepted");
    expect(stepWords(order("a", { type: "DINE_IN" }), "DELIVERED")).toBe("Order #101 served");
    expect(shortStep(order("a", { status: "READY" }))).toBe("Handed over");
    expect(shortStep(order("a", { status: "DELIVERED" }))).toBeNull();
    expect(stageIndex("ACCEPTED")).toBe(2);
  });

  it("finds an order by id or today's token", () => {
    const w = world(order("o9", { token: 139 }));
    expect(findOrder(w, "s_sai", "o9")?.id).toBe("o9");
    expect(findOrder(w, "s_sai", "%23139")?.id).toBe("o9");
    expect(findOrder(w, "s_other", "o9")).toBeNull();
  });

  it("asks for a reason when cancelling with Something else", () => {
    expect(cancelReason(0, "")).toEqual({ ok: true, text: "An item ran out" });
    expect(cancelReason(3, " x ").ok).toBe(false);
    expect(cancelReason(3, "Gas ran out")).toEqual({ ok: true, text: "Gas ran out" });
  });

  it("writes the bill", () => {
    expect(billText(order("a"), "Sri Sai Tiffins")).toContain("Masala dosa x2  ₹120");
  });
});

describe("past orders", () => {
  const w = world(
    order("d1", { token: 101, status: "DELIVERED", pay: "COMPLETED" }),
    order("c1", { token: 102, status: "CANCELLED", pay: "REFUNDED", createdAt: NOW - 30 * H }),
    order("n1", { token: 103 })
  );
  const rows = pastRows(w, "s_sai");

  it("lists finished and cancelled orders only, newest first", () => {
    expect(rows.map((r) => r.id)).toEqual(["d1", "c1"]);
    expect(rows[1].payment).toBe("UPI, refunded");
  });

  it("filters by day and payment and totals what is left", () => {
    expect(filterPast(rows, { q: "", range: 1, type: 0, pay: 0 }, NOW).map((r) => r.id)).toEqual(["d1"]);
    expect(filterPast(rows, { q: "", range: 0, type: 0, pay: 3 }, NOW).map((r) => r.id)).toEqual(["c1"]);
    expect(pastTotals(rows)).toMatchObject({ orders: 2, sales: 12600, cancelled: 1, cancelledShare: "50.0" });
  });

  it("exports CSV with a header and quoted commas", () => {
    const csv = pastCsv([{ ...rows[0], items: "Idli, vada" }]).split("\n");
    expect(csv[0]).toMatch(/^Token,Date,Time/);
    expect(csv[1]).toContain('"Idli, vada"');
  });
});

describe("changes waiting", () => {
  it("words queued changes", () => {
    const w = world(order("o1", { token: 143 }));
    expect(changeWords({ name: "order.status", args: { orderId: "o1", status: "ACCEPTED" } }, w)).toBe("Order #143 accepted");
    expect(changeWords({ name: "payment.record", args: { orderId: "o1", method: "CASH" } }, w)).toBe("Cash ₹126 received for #143");
    expect(changeWords({ name: "item.available", args: { itemId: "i1", available: false } }, w)).toBe("Masala dosa marked sold out");
  });

  it("keeps this device's confirmed changes from today", () => {
    const e = (id: string, by: string, at: number): SyncEvent => ({ seq: 1, id, shopId: "s_sai", kind: "order.accepted", summary: "#143 accepted", changes: [], at, by, mutationId: null });
    expect(sentToday([e("a", "me", NOW), e("b", "other", NOW), e("c", "me", NOW - 30 * H)], "me", NOW).map((x) => x.id)).toEqual(["a"]);
  });
});

describe("alerts and soundbox", () => {
  const placed = (by: string, id = "o1"): SyncEvent => ({ seq: 1, id: "e", shopId: "s_sai", kind: "order.placed", summary: "", changes: [{ table: "orders", op: "put", id, row: {} }], at: NOW, by, mutationId: null });

  it("rings for customers' new orders only", () => {
    const w = world(order("o1"), order("w1", { customer: "Walk-in" }));
    expect(ringingOrder(placed("customer-phone"), false, "s_sai", w)?.id).toBe("o1");
    expect(ringingOrder(placed("customer-phone"), true, "s_sai", w)).toBeNull();
    expect(ringingOrder(placed("customer-phone", "w1"), false, "s_sai", w)).toBeNull();
    expect(ringingOrder(placed("customer-phone"), false, "s_glow", w)).toBeNull();
  });

  it("reads gateway-confirmed UPI only, never a Received tap", () => {
    const paid = (by: string, method = "UPI"): SyncEvent => ({ seq: 1, id: "e", shopId: "s_sai", kind: "payment.received", summary: "", changes: [{ table: "payments", op: "put", id: "p1", row: { id: "p1", amount: 24000, method, status: "COMPLETED", payer: "Kavya Rao" } }], at: NOW, by, mutationId: null });
    expect(spokenPayment(paid("cashfree"), false, "s_sai")?.amount).toBe(24000);
    expect(spokenPayment(paid("app1234abcd"), false, "s_sai")).toBeNull();
    expect(spokenPayment(paid("cashfree", "CASH"), false, "s_sai")).toBeNull();
    expect(receivedWords(24000, "English")).toBe("240 rupees received");
    expect(receivedWords(17430, "Telugu")).toBe("174.30 రూపాయలు అందాయి");
  });
});

describe("salon and clinic", () => {
  it("formats hours and checks them", () => {
    expect(clock("14:00")).toBe("2:00 pm");
    expect(summary({ on: true, start: "10:00", end: "19:00", breakStart: "14:00", breakEnd: "15:00" })).toBe("10:00 am to 7:00 pm, break 2 to 3");
    expect(dayError({ on: true, start: "19:00", end: "10:00", breakStart: "", breakEnd: "" })).toBe("The day must end after it starts");
    expect(dayError({ on: true, start: "10", end: "19:00", breakStart: "", breakEnd: "" })).toMatch(/Write times/);
    expect(offRange({ from: "2026-11-30", to: "2026-12-01", why: "" })).toBe("30 Nov to 1 Dec");
  });

  it("keeps a booking with the person chosen at the desk", () => {
    const salon = { people: SALON_PEOPLE, assigned: { b1: "ravi" }, notes: {} };
    expect(staffFor(order("b1", { slot: NOW }), salon)).toBe("ravi");
    expect(SALON_PEOPLE.map((p) => p.id)).toContain(staffFor(order("b2", { slot: NOW }), salon));
  });

  it("says when a booking runs late", () => {
    expect(bookingState(order("b", { status: "ACCEPTED", slot: NOW - 10 * 60_000 }), NOW).word).toBe("Running late");
    expect(bookingState(order("b", { status: "CANCELLED", cancelReason: "No-show" }), NOW).word).toBe("No-show");
  });

  it("orders the clinic queue: checked in first, skipped last", () => {
    const clinic: Clinic = { doctors: [], onDuty: "", skipped: ["q2"] };
    const w = world(
      order("q1", { token: 112, status: "PREPARING", updatedAt: NOW }),
      order("q2", { token: 113, status: "ACCEPTED" }),
      order("q3", { token: 114, status: "ACCEPTED" }),
      order("q4", { token: 115 })
    );
    const q = queueOf(w, "s_sai", clinic, NOW);
    expect(q.seeing?.id).toBe("q1");
    expect(q.waiting.map((o) => o.id)).toEqual(["q3", "q4", "q2"]);
    expect(q.next?.id).toBe("q3");
    expect(clinicToken({ token: 112 })).toBe(12);
    expect(feeFromRupees("300")).toBe(30000);
    expect(feeFromRupees("20000")).toBeNull();
  });
});

describe("a doctor's week and queue, chosen on pickers", () => {
  it("reads and writes the days a doctor sees patients", () => {
    expect(daysOf("Mon to Sat")).toEqual([true, true, true, true, true, true, false]);
    expect(daysOf("Tue, Thu, Sat")).toEqual([false, true, false, true, false, true, false]);
    expect(daysOf("Every day")).toEqual([true, true, true, true, true, true, true]);
    expect(daysOf("Mon to Wed, Fri")).toEqual([true, true, true, false, true, false, false]);
    expect(daysText([true, true, true, true, true, true, false])).toBe("Mon to Sat");
    expect(daysText([false, true, false, true, false, true, false])).toBe("Tue, Thu, Sat");
    expect(daysText([true, true, true, true, true, true, true])).toBe("Every day");
    expect(daysText([true, true, false, false, false, false, false])).toBe("Mon, Tue");
    expect(daysText([true, true, true, false, true, false, false])).toBe("Mon to Wed, Fri");
    expect(daysText([false, false, false, false, false, false, false])).toBe("");
  });

  it("reads and writes when the queue opens and how many tokens it gives", () => {
    expect(queueTimesOf("Opens 9:30 am, closes when 30 tokens are given")).toEqual({ opens: "09:30", tokens: 30 });
    expect(queueTimesOf("Opens 4:30 pm, closes when 25 tokens are given")).toEqual({ opens: "16:30", tokens: 25 });
    expect(queueTimesOf("")).toEqual({ opens: "", tokens: 0 });
    expect(queueTimesText("16:30", 25)).toBe("Opens 4:30 pm, closes when 25 tokens are given");
  });
});
