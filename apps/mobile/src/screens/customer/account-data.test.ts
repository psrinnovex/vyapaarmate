import { seedWorld } from "@shared/sync/seed";
import type { Order, Shop } from "@shared/sync/model";
import {
  bookingsOf,
  consentRows,
  dataExport,
  dayWord,
  earlierLine,
  formatPhoneInput,
  languageName,
  nowChip,
  passwordStrength,
  phoneError,
  searchFaqs,
  shopAction,
  splitOrders,
  statusChip,
  ticketChip,
  ticketRef,
  ticketsOf,
} from "./account-data";
import { backToTask, flowDepth } from "./sign-in-flow";
import { emptyProfile, parseProfile } from "./profile";

jest.mock("@/sync", () => ({ prefs: { get: jest.fn(async () => null), set: jest.fn(), remove: jest.fn() }, requestCode: jest.fn() }));

const NOW = Date.parse("2026-11-26T06:30:00Z"); // 12:00 pm in India
const world = seedWorld(NOW);
const shop = (kind: Shop["kind"]) => Object.values(world.shops).find((s) => s.kind === kind)!;
const order = (patch: Partial<Order>): Order =>
  ({ id: "o_1", shopId: shop("tiffin").id, token: 142, publicToken: "pt_1", customerId: "c_1", customer: "Kavya", phone: "9000001008", type: "PICKUP", lines: [{ itemId: "i", name: "Idli (2)", qty: 2, price: 4000 }], subtotal: 8000, discount: 0, gst: 0, deliveryFee: 0, total: 8000, offerCode: "", status: "NEW", pay: "PENDING", method: "CASH", note: "", slot: null, steps: [], cancelReason: "", createdAt: NOW, updatedAt: NOW, ...patch }) as Order;

describe("sign-in checks", () => {
  test("phone numbers", () => {
    expect(phoneError("")).toBe("Enter your mobile number");
    expect(phoneError("98765")).toBe("Enter a 10-digit Indian mobile number");
    expect(phoneError("5876543210")).toBe("Indian mobile numbers start with 6, 7, 8 or 9");
    expect(phoneError("+91 98765 43210")).toBeNull();
    expect(formatPhoneInput("+919876543210")).toBe("98765 43210");
  });

  test("password strength", () => {
    expect(passwordStrength("")).toEqual({ score: 0, word: "" });
    expect(passwordStrength("short")).toEqual({ score: 1, word: "Too short." });
    expect(passwordStrength("longenough")).toEqual({ score: 2, word: "Fair." });
    expect(passwordStrength("masala dosa morning").score).toBe(3);
    expect(passwordStrength("Masala dosa 4 me").word).toBe("Strong.");
  });

  test("leaving the sign-in flow closes only its screens", () => {
    expect(flowDepth(["(tabs)", "sign-in/index", "sign-in/code"])).toBe(2);
    expect(flowDepth(["(tabs)", "shop/[slug]/index", "sign-in/index", "sign-up", "sign-in/code"])).toBe(3);
    expect(flowDepth(["reset-password/new"])).toBe(0);
    expect(flowDepth(["(tabs)", "me/delete"])).toBe(0);
  });

  test("signing in lands on Home, or back on the task that asked for it", () => {
    // From the Account or Orders tab: Home
    expect(backToTask(["(tabs)", "sign-in/index", "sign-in/code"])).toBe(0);
    expect(backToTask(["(tabs)", "sign-in/index", "sign-up", "sign-in/code"])).toBe(0);
    expect(backToTask(["(tabs)", "sign-in/index", "sign-in/email"])).toBe(0);
    // Opened from a link, with nothing under it: Home
    expect(backToTask(["sign-in/index", "sign-in/code"])).toBe(0);
    // From the cart, checkout or a shop: back there
    expect(backToTask(["(tabs)", "cart", "sign-in/index", "sign-in/code"])).toBe(2);
    expect(backToTask(["(tabs)", "shop/[slug]/index", "checkout/index", "sign-in/index", "sign-up", "sign-in/code"])).toBe(3);
    // Adding a phone from the Account tab is no sign-in: back to the account
    expect(backToTask(["(tabs)", "sign-in/index", "sign-in/code"], true)).toBe(2);
  });
});

describe("orders and bookings", () => {
  test("chips and lines", () => {
    const tiffin = shop("tiffin");
    expect(statusChip(tiffin, order({ status: "NEW" }))).toEqual({ tone: "wait", text: "Waiting to accept" });
    expect(statusChip(tiffin, order({ status: "READY" }))).toEqual({ tone: "ok", text: "Ready for pickup" });
    expect(statusChip(tiffin, order({ status: "CANCELLED" })).tone).toBe("bad");
    const salon = shop("salon");
    const tomorrow = NOW + 86_400_000 + 4.5 * 3_600_000;
    expect(nowChip(salon, order({ shopId: salon.id, status: "ACCEPTED", slot: tomorrow }), NOW)).toEqual({ tone: "new", text: "Tomorrow, 4:30 pm" });
    expect(dayWord(NOW, NOW)).toBe("Today");
    expect(earlierLine(order({ status: "CANCELLED", createdAt: Date.parse("2026-11-24T05:00:00Z") }))).toBe("24 Nov, Idli (2) ×2, cancelled");
  });

  test("now and earlier, bookings upcoming and past", () => {
    const list = [order({ id: "a", status: "READY" }), order({ id: "b", status: "DELIVERED" }), order({ id: "c", shopId: shop("clinic").id, status: "ACCEPTED" }), order({ id: "d", shopId: shop("salon").id, status: "DELIVERED" })];
    const split = splitOrders(list);
    expect(split.now.map((o) => o.id)).toEqual(["a", "c"]);
    expect(split.earlier.map((o) => o.id)).toEqual(["b", "d"]);
    const bookings = bookingsOf(world, list);
    expect(bookings.upcoming.map((o) => o.id)).toEqual(["c"]);
    expect(bookings.past.map((o) => o.id)).toEqual(["d"]);
  });

  test("saved shop buttons", () => {
    expect(shopAction(shop("salon"))).toBe("Book");
    expect(shopAction(shop("clinic"))).toBe("Join");
    expect(shopAction(shop("kirana"))).toBe("Order");
  });
});

describe("privacy, help and data", () => {
  test("consent rows: one per shop, overrides win, clinics have no offers", () => {
    const tiffin = shop("tiffin");
    const clinic = shop("clinic");
    const rows = consentRows(world, [order({ id: "x", shopId: clinic.id }), order({ id: "y" }), order({ id: "z" })], { [tiffin.id]: { offers: true } });
    expect(rows.map((r) => r.shop.id)).toEqual([tiffin.id, clinic.id]);
    expect(rows[0].offers).toBe(true);
    expect(rows[0].label).toBe("Order updates on WhatsApp");
    expect(rows[1]).toMatchObject({ hasOffers: false, label: "Queue and booking updates" });
  });

  test("tickets: the customer's own, newest first, with a stable number", () => {
    const w = { ...world, tickets: { a: { id: "tk_a", shopId: shop("tiffin").id, from: "Kavya", subject: "Paid but not confirmed", priority: "HIGH" as const, status: "WAITING" as const, at: NOW, phone: "9000001008" }, b: { id: "tk_b", shopId: null, from: "x", subject: "y", priority: "LOW" as const, status: "OPEN" as const, at: NOW, phone: "9999999999" } } };
    const mine = ticketsOf(w, { phone: "9000001008" });
    expect(mine.map((t) => t.id)).toEqual(["tk_a"]);
    expect(ticketChip(mine[0])).toEqual({ tone: "new", text: "Answered" });
    expect(ticketRef("tk_a")).toMatch(/^T-\d{5}$/);
    expect(ticketRef("tk_a")).toBe(ticketRef("tk_a"));
    expect(ticketsOf(w, null)).toEqual([]);
    expect(ticketsOf(w, { phone: null })).toEqual([]);
    // Signed in by email: no phone on the account, the ticket carries the account that ordered.
    const byEmail = { ...w, tickets: { ...w.tickets, c: { id: "tk_c", shopId: null, from: "Kavya", subject: "Not collected", priority: "HIGH" as const, status: "OPEN" as const, at: NOW, phone: "9000001010", account: "a_email" } } };
    expect(ticketsOf(byEmail, { id: "a_email", phone: null }).map((t) => t.id)).toEqual(["tk_c"]);
  });

  test("help search", () => {
    expect(searchFaqs("refund").map((f) => f.q)).toEqual(["How refunds work"]);
    expect(searchFaqs("").length).toBe(6);
  });

  test("data file in rupees with saved shop names", () => {
    const data = dataExport(world, { name: "Kavya Rao", phone: "9000001008", email: null }, [order({})], { consent: {}, consentLog: [], saved: [shop("salon").id, "gone"] }, NOW);
    expect(data.savedShops).toEqual([shop("salon").name]);
    expect(data.orders[0]).toMatchObject({ token: 142, total: 80, lines: [{ name: "Idli (2)", qty: 2, price: 40 }] });
    expect(data.exportedAt).toBe("2026-11-26T06:30:00.000Z");
  });

  test("language names", () => {
    expect(languageName(null)).toBe("English");
    expect(languageName("te")).toBe("తెలుగు");
    expect(languageName("ಕನ್ನಡ")).toBe("ಕನ್ನಡ");
  });

  test("saved profile reads older and damaged values", () => {
    expect(parseProfile(null)).toEqual(emptyProfile);
    expect(parseProfile("{bad")).toEqual(emptyProfile);
    expect(parseProfile(JSON.stringify({ saved: ["s1"], settings: { queue: false } }))).toMatchObject({ saved: ["s1"], settings: { updates: true, queue: false, reminders: true } });
  });
});
