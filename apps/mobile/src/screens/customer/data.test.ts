import { seedWorld } from "@shared/sync/seed";
import { gstRateOf, runMutation, type Order, type World } from "@shared/sync/model";
import { atIST, canCancel, checkDetails, clock, dishStatus, invoiceNo, istDayOf, laterOptions, openLine, orderByKey, parseHours, quote, readScan, shopBySlug, slotsFor, upiLink } from "./data";
import { alertsFor, splitAlerts } from "./alerts";
import { parseSaved, withQty } from "./store";

const NOW = Date.parse("2026-11-26T07:00:00Z"); // 12:30 pm in India
const world: World = seedWorld(NOW);
const sai = shopBySlug(world, "sri-sai-tiffins")!;
const menu = Object.values(world.items).filter((i) => i.shopId === sai.id && i.available && i.stock !== 0);

describe("hours", () => {
  it("reads opening hours and writes clock times", () => {
    expect(parseHours("9:00 am to 1:00 pm, 5:00 pm to 8:30 pm")).toEqual([
      { from: 540, to: 780 },
      { from: 1020, to: 1230 },
    ]);
    expect(clock(570)).toBe("9:30 am");
    expect(clock(1230, false)).toBe("8:30");
  });
  it("says when an open shop closes, and closed when the owner paused orders", () => {
    expect(openLine(sai, NOW).open).toBe(sai.open);
    expect(openLine({ ...sai, open: false }, NOW)).toEqual({ open: false, text: "Closed now" });
  });
  it("offers later pickups only after the kitchen's time, every 15 minutes", () => {
    const times = laterOptions(sai, NOW);
    for (const t of times) expect(t).toBeGreaterThanOrEqual(NOW + sai.prepMinutes * 60_000);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(15 * 60_000);
  });
});

describe("pricing", () => {
  it("prices a cart as order.place charges it", () => {
    const lines = [{ itemId: menu[0].id, qty: 2 }];
    const q = quote(world, sai, lines, "PICKUP", "");
    expect(q.subtotal).toBe(menu[0].price * 2);
    expect(q.gst).toBe(Math.round((q.subtotal * gstRateOf(sai)) / 10000));
    expect(q.total).toBe(q.subtotal + q.gst + q.platformFee);
    const placed = runMutation(
      world,
      { id: "m1", name: "order.place", args: { shopId: sai.id, customer: { name: "Kavya Rao", phone: "9876543210", updates: true, offers: false }, type: "PICKUP", lines, method: "CASH" }, at: NOW },
      { role: "customer", shopId: null, device: "t" },
      NOW,
    );
    const order = placed.changes.find((c) => c.table === "orders" && c.op === "put") as { row: Order } | undefined;
    expect(order?.row.total).toBe(q.total);
  });
  it("refuses an unknown offer code with the shop's words", () => {
    expect(quote(world, sai, [{ itemId: menu[0].id, qty: 1 }], "PICKUP", "nope").offerError).toBe(`The code NOPE is not active at ${sai.name}.`);
  });
  it("adds, changes and removes cart lines, at most 50 of one thing", () => {
    let lines = withQty([], "a", 2, "less spicy");
    expect(lines).toEqual([{ itemId: "a", qty: 2, note: "less spicy" }]);
    lines = withQty(lines, "a", 80);
    expect(lines[0].qty).toBe(50);
    expect(withQty(lines, "a", 0)).toEqual([]);
  });
});

describe("checkout details", () => {
  it("asks for a name, an Indian mobile number, an address for delivery and the age check", () => {
    expect(checkDetails({ name: "K", phone: "12345", address: "", adult: false }, true)).toEqual({
      name: "Add your name so the shop knows whose order it is.",
      phone: "Enter a 10-digit Indian mobile number.",
      address: "Add the full address: house, street and area.",
      adult: "You need to be 18 or older to order.",
    });
    expect(checkDetails({ name: "Kavya", phone: "+91 98765 43210", address: "", adult: true }, false)).toEqual({});
    expect(checkDetails({ name: "Kavya", phone: "5876543210", address: "", adult: true }, false).phone).toBe("Indian mobile numbers start with 6, 7, 8 or 9.");
  });
  it("asks for an email when the code goes there (phone codes off)", () => {
    const kavya = { name: "Kavya", phone: "98765 43210", address: "", adult: true };
    expect(checkDetails(kavya, false, true).email).toBe("Enter your email. We send the code there.");
    expect(checkDetails({ ...kavya, email: "kavya@" }, false, true).email).toBe("Enter an email address like name@gmail.com.");
    expect(checkDetails({ ...kavya, email: "kavya@example.com" }, false, true)).toEqual({});
    expect(checkDetails(kavya, false)).toEqual({});
  });
});

describe("orders and bookings", () => {
  const order = Object.values(world.orders).find((o) => o.shopId === sai.id)!;
  it("finds an order by its tracking key or id", () => {
    expect(orderByKey(world, order.publicToken)?.id).toBe(order.id);
    expect(orderByKey(world, order.id)?.id).toBe(order.id);
    expect(orderByKey(world, "")).toBeNull();
  });
  it("lets the customer cancel until accepted, and a booking until two hours before", () => {
    expect(canCancel({ ...order, status: "NEW" }, false, NOW)).toBe(true);
    expect(canCancel({ ...order, status: "ACCEPTED" }, false, NOW)).toBe(false);
    expect(canCancel({ ...order, status: "ACCEPTED", slot: NOW + 3 * 3_600_000 }, true, NOW)).toBe(true);
    expect(canCancel({ ...order, status: "ACCEPTED", slot: NOW + 3_600_000 }, true, NOW)).toBe(false);
  });
  it("shows the bill's own number, or a unique one for bills made before numbering began", () => {
    expect(invoiceNo({ ...order, billNo: "26-27/142" })).toBe("26-27/142");
    expect(invoiceNo({ ...order, billNo: undefined, publicToken: "ab12cd34ef56" })).toBe("AB12CD34");
  });
  it("marks past and overlapping booking times as taken", () => {
    const clinic = Object.values(world.shops).find((s) => s.kind === "clinic")!;
    const slots = slotsFor(world, clinic, istDayOf(NOW), 15, NOW, null);
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) if (s.at < NOW + 15 * 60_000) expect(s.taken).toBe(true);
    expect(atIST("2026-11-26", 570)).toBe(Date.parse("2026-11-26T04:00:00Z"));
  });
});

describe("UPI and scanning", () => {
  it("builds the upi://pay link with the shop's UPI ID, amount and order", () => {
    const link = upiLink({ upi: "srisai@okaxis", name: "Sri Sai Tiffins" }, { total: 17430, token: 142, publicToken: "abc123" });
    expect(link).toBe("upi://pay?pa=srisai%40okaxis&pn=Sri+Sai+Tiffins&am=174.30&cu=INR&tn=Order+142+at+Sri+Sai+Tiffins&tr=abc123");
  });
  it("reads shop links, tracking links and shop codes, and refuses payment QRs", () => {
    expect(readScan("https://www.vyapaarmate.com/s/sri-sai-tiffins?src=qr")).toEqual({ kind: "shop", slug: "sri-sai-tiffins" });
    expect(readScan("vyapaarmate.com/s/Glow-Salon")).toEqual({ kind: "shop", slug: "glow-salon" });
    expect(readScan("https://vyapaarmate.in/o/t1a2b3")).toEqual({ kind: "order", key: "t1a2b3" });
    expect(readScan(" sri-sai-tiffins ")).toEqual({ kind: "shop", slug: "sri-sai-tiffins" });
    expect(readScan("upi://pay?pa=x@y&am=10")).toEqual({ kind: "pay" });
    expect(readScan("https://evil.example/s/sri-sai-tiffins")).toEqual({ kind: "unknown" });
    expect(readScan("")).toEqual({ kind: "unknown" });
  });
});

describe("notifications", () => {
  it("lists the customer's own order news, newest first, split into today and earlier", () => {
    const order = Object.values(world.orders).find((o) => o.shopId === sai.id)!;
    const ready: Order = {
      ...order,
      status: "READY",
      steps: [
        { status: "NEW", at: NOW - 600_000 },
        { status: "ACCEPTED", at: NOW - 500_000 },
        { status: "READY", at: NOW - 60_000 },
      ],
    };
    const alerts = alertsFor({ ...world, orders: { ...world.orders, [ready.id]: ready } }, [ready], NOW);
    expect(alerts[0].title).toBe(`Order #${ready.token} is ready`);
    expect(alerts[0].fresh).toBe(true);
    expect(alerts.map((a) => a.at)).toEqual([...alerts.map((a) => a.at)].sort((a, b) => b - a));
    expect(splitAlerts(alerts, NOW).today.length).toBeGreaterThan(0);
  });
});

describe("saved state", () => {
  it("keeps defaults for anything an older or damaged save lacks", () => {
    expect(parseSaved(null).cart.lines).toEqual([]);
    expect(parseSaved("{not json").loaded).toBe(true);
    const s = parseSaved(JSON.stringify({ cart: { shopId: "s1", lines: [{ itemId: "a", qty: 1 }] } }));
    expect(s.cart.shopId).toBe("s1");
    expect(s.checkout.updates).toBe(true);
  });
});

describe("dish cards in search", () => {
  const anna = shopBySlug(world, "annapurna-kirana")!;
  const glow = shopBySlug(world, "glow-salon")!;
  const care = shopBySlug(world, "care-clinic")!;
  const first = (shopId: string) => Object.values(world.items).find((i) => i.shopId === shopId && i.available && i.stock !== 0)!;

  it("says when a dish is ready, or that a kirana packs it", () => {
    expect(dishStatus(first(sai.id), { ...sai, open: true })).toEqual({ ok: true, text: `Ready in ${sai.prepMinutes} min` });
    expect(dishStatus(first(anna.id), { ...anna, open: true })).toEqual({ ok: true, text: `Packs in ${anna.prepMinutes} min` });
  });

  it("says a salon service or a consultation is booked for a time", () => {
    const cut = first(glow.id);
    expect(dishStatus(cut, { ...glow, open: true })).toEqual({ ok: true, text: `${cut.minutes ?? 30} min, book a time` });
    const visit = first(care.id);
    expect(dishStatus(visit, { ...care, open: true })).toEqual({ ok: true, text: `About ${visit.minutes ?? 15} min, book a time` });
  });

  it("says not available when the item is off, sold out or the shop is closed", () => {
    const dish = first(sai.id);
    const no = { ok: false, text: "Not available now" };
    expect(dishStatus({ ...dish, available: false }, { ...sai, open: true })).toEqual(no);
    expect(dishStatus({ ...dish, stock: 0 }, { ...sai, open: true })).toEqual(no);
    expect(dishStatus(dish, { ...sai, open: false })).toEqual(no);
  });
});
