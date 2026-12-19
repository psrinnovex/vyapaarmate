import { customerFee } from "@shared/billing/fees";
import { inr, time } from "@shared/sync/format";
import { dayHours } from "@shared/hours";
import { cleanPhone, gstRateOf, inSection, isService, istDay, onMenu, IST_OFFSET_MS, LATER_TODAY_MS, phonePattern, type Category, type Item, type Offer, type Order, type OrderStatus, type OrderType, type Shop, type ShopKind, type World } from "@shared/sync/model";
import { findOffer, offerDiscount, offerProblem, usesBy } from "@shared/sync/offers";
import { stepWord } from "./words";

/**
 * The customer screens' lookups and sums, as the website's screens/shop/parts/data.ts has them:
 * shops, items, orders by the keys links carry, opening hours, clinic queues, invoice numbers,
 * and pricing a cart exactly the way `order.place` will. Pure functions (tested in data.test.ts).
 */

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export function shopBySlug(world: World, slug: string): Shop | null {
  return Object.values(world.shops).find((s) => s.slug === slug) ?? null;
}

export function categoriesOf(world: World, shopId: string): Category[] {
  return Object.values(world.categories)
    .filter((c) => c.shopId === shopId)
    .sort((a, b) => a.sort - b.sort);
}

export function itemsOf(world: World, shopId: string, categoryId?: string): Item[] {
  return Object.values(world.items)
    .filter((i) => i.shopId === shopId && onMenu(i) && (!categoryId || inSection(i, categoryId)))
    .sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}

/** An item from its link key: the slug of its name ("masala-dosa") or its id. */
export function itemByKey(world: World, shopId: string, key: string): Item | null {
  const items = itemsOf(world, shopId);
  return items.find((i) => i.id === key) ?? items.find((i) => slugify(i.name) === key) ?? items.find((i) => slugify(i.name).startsWith(key)) ?? null;
}

export const itemSlug = (item: Item) => slugify(item.name);

/** The key an order's tracking link carries (the shop sends it on WhatsApp). */
export const orderKey = (order: Order) => order.publicToken;

export function orderByKey(world: World, key: string): Order | null {
  if (!key) return null;
  return world.orders[key] ?? Object.values(world.orders).find((o) => o.publicToken === key) ?? null;
}

// ---------- Words ----------

/** One sentence ends without a period (docs/unslop.md); two or more keep theirs. */
export function sentence(text: string) {
  const t = text.trim();
  return /[.?!]\s/.test(t) ? t : t.replace(/\.$/, "");
}

export const kindWord: Record<ShopKind, string> = {
  tiffin: "Tiffin centre",
  kitchen: "Kitchen",
  bakery: "Bakery",
  kirana: "Kirana",
  salon: "Salon",
  clinic: "Clinic",
};

/** A dish card's status line in search: "Ready in 12 min", "30 min, book a time" or not available. */
export function dishStatus(item: Item, shop: Shop): { ok: boolean; text: string } {
  if (!item.available || item.stock === 0 || !shop.open) return { ok: false, text: "Not available now" };
  if (shop.kind === "clinic") return { ok: true, text: `About ${item.minutes ?? 15} min, book a time` };
  if (shop.kind === "salon") return { ok: true, text: `${item.minutes ?? 30} min, book a time` };
  return { ok: true, text: `${shop.kind === "kirana" ? "Packs" : "Ready"} in ${shop.prepMinutes} min` };
}

/** Order types this shop offers, in the order the cart shows them. */
export function orderTypes(shop: Shop): { type: OrderType; label: string }[] {
  if (isService(shop.kind)) return [{ type: "SERVICE_AT_LOCATION", label: shop.kind === "clinic" ? "At the clinic" : "At the salon" }];
  // The owner's ordering rules (B42); pickup stays when nothing else is on, as the server keeps one way.
  const list: { type: OrderType; label: string }[] = [];
  if (shop.pickup !== false) list.push({ type: "PICKUP", label: "Pickup" });
  if (shop.kind === "tiffin" && shop.dineIn !== false) list.push({ type: "DINE_IN", label: "Eat here" });
  if (shop.delivery) list.push({ type: "DELIVERY", label: "Delivery" });
  return list.length ? list : [{ type: "PICKUP", label: "Pickup" }];
}

/** The cart's way of ordering: the customer's pick while the shop still takes it, else the shop's first way */
export function cartType(shop: Shop, chosen: OrderType | null | undefined): OrderType {
  const types = orderTypes(shop);
  return types.find((t) => t.type === chosen)?.type ?? types[0].type;
}

/** "Pickup, dine-in" */
export function typesChip(shop: Shop) {
  return orderTypes(shop)
    .map((t) => (t.type === "DINE_IN" ? "dine-in" : t.label.toLowerCase()))
    .join(", ")
    .replace(/^./, (c) => c.toUpperCase());
}

export function typePhrase(type: OrderType) {
  return { PICKUP: "pickup", DINE_IN: "eat here", DELIVERY: "delivery", SERVICE_AT_LOCATION: "at the shop" }[type];
}

/** The steps an order goes through, for the tracking list. */
export function stepsFor(kind: ShopKind): OrderStatus[] {
  if (isService(kind)) return ["NEW", "ACCEPTED", "PREPARING", "DELIVERED"];
  return ["NEW", "ACCEPTED", "PREPARING", "READY", "DELIVERED"];
}

/** Chip tone and words for an order's state in lists. */
export function statusChip(shop: Shop, order: Order): { tone: "plain" | "wait" | "ok" | "bad"; text: string } {
  if (order.status === "CANCELLED") return { tone: "bad", text: "Cancelled" };
  if (order.status === "DELIVERED") return { tone: "plain", text: stepWord(shop.kind, "DELIVERED", order.type) };
  if (order.status === "NEW") return { tone: "wait", text: isService(shop.kind) ? "Waiting to confirm" : "Waiting to accept" };
  return { tone: "ok", text: stepWord(shop.kind, order.status, order.type) };
}

/** "Masala dosa ×2, Filter coffee ×1" (names as the shop wrote them). */
export function linesList(lines: { name: string; qty: number }[], max = 3) {
  const shown = lines.slice(0, max).map((l) => `${l.name} ×${l.qty}`);
  return lines.length > max ? `${shown.join(", ")} and ${lines.length - max} more` : shown.join(", ");
}

/** Where the customer pays when not by UPI. */
export const counterWord = (kind: ShopKind) => (kind === "clinic" ? "at the clinic" : kind === "salon" ? "at the salon" : "at the counter");

// ---------- Hours (India time) ----------

const IST = (at: number) => new Date(at + IST_OFFSET_MS);

export const minutesOfDayIST = (at: number) => {
  const d = IST(at);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

/** "9:00 am to 1:00 pm, 5:00 pm to 8:00 pm" as minute ranges. */
export function parseHours(hours: string): { from: number; to: number }[] {
  const toMin = (t: string) => {
    const m = t.trim().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
    if (!m) return null;
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase() === "pm") h += 12;
    return h * 60 + Number(m[2] ?? 0);
  };
  return hours
    .split(",")
    .map((part) => part.split(/\s+to\s+/i))
    .map(([a, b]) => ({ from: toMin(a ?? ""), to: toMin(b ?? "") }))
    .filter((r): r is { from: number; to: number } => r.from !== null && r.to !== null);
}

/** 570 → "9:30 am" (or "9:30" without the period). */
export function clock(minutes: number, withPeriod = true) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")}${withPeriod ? (h < 12 ? " am" : " pm") : ""}`;
}

/** "Open till 10:30 pm", or "Closed now" when the owner has paused orders. */
export function openLine(shop: Shop, now: number) {
  if (shop.status === "CLOSED") return { open: false, text: "Closed on VyapaarMate" };
  if (shop.status !== "APPROVED") return { open: false, text: "Not taking orders yet" };
  if (!shop.open) return { open: false, text: "Closed now" };
  const today = now ? dayHours(shop, now) : shop.hours;
  if (!today) return { open: false, text: "Closed today" };
  const ranges = parseHours(today);
  const nowMin = now ? minutesOfDayIST(now) : 0;
  const current = ranges.find((r) => nowMin >= r.from && nowMin < r.to) ?? ranges[ranges.length - 1];
  return { open: true, text: current ? `Open till ${clock(current.to)}` : "Open now" };
}

/** Epoch ms for a minute of a given India day (YYYY-MM-DD). */
export function atIST(day: string, minutes: number) {
  return Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS + minutes * 60_000;
}

export function istDayOf(at: number) {
  return IST(at).toISOString().slice(0, 10);
}

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options });
const longDay = fmt({ weekday: "long", day: "numeric", month: "long" });
const shortDay = fmt({ weekday: "short", day: "numeric", month: "short" });
const dayMonthFormat = fmt({ day: "numeric", month: "short" });
/** "Saturday 28 November" */
export const longDate = (at: number) => longDay.format(at).replace(",", "");
/** "Fri 27 Nov" */
export const shortDate = (at: number) => shortDay.format(at).replace(",", "");
/** "26 Nov" */
export const dayMonth = (at: number) => dayMonthFormat.format(at);
/** "Fri" and "27" for the day picker. */
export const weekdayShort = (at: number) => fmt({ weekday: "short" }).format(at);
export const dayNumber = (at: number) => fmt({ day: "numeric" }).format(at);

// ---------- Pricing: the same sums order.place makes ----------

export interface CartLine {
  itemId: string;
  qty: number;
  note?: string;
}

export interface QuoteLine {
  item: Item;
  qty: number;
  note: string;
  amount: number;
  problem: string | null;
}

export interface Quote {
  lines: QuoteLine[];
  count: number;
  subtotal: number;
  discount: number;
  offerCode: string;
  offerError: string | null;
  /** The offer applied, when the code works. */
  offer: Offer | null;
  gst: number;
  deliveryFee: number;
  /** VyapaarMate's handling fee (features/billing/fees), outside the shop's GST. */
  platformFee: number;
  total: number;
  minutes: number;
  problem: string | null;
}

/** The cart's sums, with the same offer rules the order model keeps (features/sync/offers); `phone` checks a limit per customer. */
export function quote(world: World, shop: Shop, lines: CartLine[], type: OrderType, offerCode: string, phone = "", now = Date.now()): Quote {
  const out: QuoteLine[] = [];
  for (const line of lines) {
    const item = world.items[line.itemId];
    if (!item || item.shopId !== shop.id) continue;
    let problem: string | null = null;
    if (!onMenu(item)) problem = `${item.name} is no longer on the menu. Remove it to continue.`;
    else if (!item.available) problem = `${item.name} just sold out. Remove it to continue.`;
    else if (item.stock !== null && item.stock < line.qty) problem = `Only ${item.stock} ${item.name} left. Change the quantity to continue.`;
    out.push({ item, qty: line.qty, note: line.note ?? "", amount: item.price * line.qty, problem });
  }
  const subtotal = out.reduce((sum, l) => sum + l.amount, 0);
  let discount = 0;
  let code = "";
  let offerError: string | null = null;
  let applied: Offer | null = null;
  if (offerCode) {
    const offer = findOffer(world.offers, shop.id, offerCode);
    const used = offer && phonePattern.test(phone) ? usesBy(world.orders, shop.id, phone, offer.code) : undefined;
    offerError = offerProblem(offer, offerCode, shop.name, subtotal, istDay(now), used);
    if (!offerError && offer) {
      discount = offerDiscount(offer, subtotal);
      code = offer.code;
      applied = offer;
    }
  }
  const deliveryFee = type === "DELIVERY" ? shop.deliveryFee : 0;
  const taxable = subtotal - discount;
  const gst = Math.round((taxable * gstRateOf(shop)) / 10000);
  return {
    lines: out,
    count: out.reduce((n, l) => n + l.qty, 0),
    subtotal,
    discount,
    offerCode: code,
    offerError,
    offer: applied,
    gst,
    deliveryFee,
    platformFee: customerFee("app", taxable),
    total: taxable + gst + deliveryFee + customerFee("app", taxable),
    minutes: out.reduce((n, l) => n + (l.item.minutes ?? 0) * l.qty, 0),
    problem: out.find((l) => l.problem)?.problem ?? null,
  };
}

/** Times a "Later today" pickup can be ready: every 15 minutes inside today's hours, after the kitchen's time. */
export function laterOptions(shop: Shop, now: number) {
  // The owner can turn orders for later off (B42); they go up to 3 hours ahead.
  if (!now || shop.laterToday === false) return [] as number[];
  const day = istDayOf(now);
  const earliest = minutesOfDayIST(now + shop.prepMinutes * 60_000) + 15;
  const out: number[] = [];
  for (const r of parseHours(dayHours(shop, now))) for (let m = Math.ceil(Math.max(r.from, earliest) / 15) * 15; m <= r.to - 15; m += 15) out.push(atIST(day, m));
  return out.filter((at) => at - now <= LATER_TODAY_MS);
}

export function readyAtTime(shop: Shop, order: Order) {
  return time(order.createdAt + shop.prepMinutes * 60_000);
}

// ---------- Checkout details ----------

export type DetailErrors = Partial<Record<"name" | "phone" | "email" | "address" | "adult", string>>;

const emailShape = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The same checks as the website's checkout (and order.place). */
export function checkDetails(v: { name: string; phone: string; email?: string; address: string; adult: boolean }, delivery: boolean, needEmail = false): DetailErrors {
  const e: DetailErrors = {};
  if (v.name.trim().length < 2) e.name = "Add your name so the shop knows whose order it is.";
  const p = cleanPhone(v.phone);
  if (!p) e.phone = "Enter your mobile number.";
  else if (!phonePattern.test(p)) e.phone = p.length !== 10 ? "Enter a 10-digit Indian mobile number." : "Indian mobile numbers start with 6, 7, 8 or 9.";
  // Phone codes off (no WhatsApp yet): the code goes to an email.
  if (needEmail && !emailShape.test((v.email ?? "").trim())) e.email = (v.email ?? "").trim() ? "Enter an email address like name@gmail.com." : "Enter your email. We send the code there.";
  if (delivery && v.address.trim().length < 10) e.address = "Add the full address: house, street and area.";
  if (!v.adult) e.adult = "You need to be 18 or older to order.";
  return e;
}

// ---------- Bookings and clinic queues ----------

/** How long a booking takes (at least 15 minutes). */
export function bookingMinutes(world: World, order: Pick<Order, "lines">) {
  return Math.max(
    15,
    order.lines.reduce((s, l) => s + (world.items[l.itemId]?.minutes ?? 15) * l.qty, 0),
  );
}

export interface Slot {
  at: number;
  label: string;
  minutes: number;
  taken: boolean;
}

/** A day's times for a booking: every 15 minutes at a clinic, 30 at a salon; taken when past or overlapping another booking. */
export function slotsFor(world: World, shop: Shop, day: string, duration: number, now: number, skip: string | null): Slot[] {
  const step = shop.kind === "clinic" ? 15 : 30;
  const busy = Object.values(world.orders)
    .filter((o) => o.shopId === shop.id && o.slot && o.id !== skip && o.status !== "CANCELLED" && o.status !== "DELIVERED")
    .map((o) => ({ from: o.slot as number, to: (o.slot as number) + bookingMinutes(world, o) * 60_000 }));
  const out: Slot[] = [];
  // that day's hours: Sunday's own, or none on a holiday
  for (const r of parseHours(dayHours(shop, atIST(day, 12 * 60)))) {
    for (let m = r.from; m + duration <= r.to; m += step) {
      const at = atIST(day, m);
      const end = at + duration * 60_000;
      const taken = at < now + 15 * 60_000 || busy.some((b) => at < b.to && end > b.from);
      out.push({ at, label: clock(m, false), minutes: m, taken });
    }
  }
  return out;
}

/** Clinic queue for today: who is being seen and who is waiting. */
export function queueOf(world: World, shopId: string, now: number) {
  const day = istDayOf(now || Date.now());
  const today = Object.values(world.orders)
    .filter((o) => o.shopId === shopId && istDayOf(o.createdAt) === day && o.status !== "CANCELLED")
    .sort((a, b) => a.token - b.token);
  const seeing = today.find((o) => o.status === "PREPARING") ?? null;
  const done = today.filter((o) => o.status === "DELIVERED" || o.status === "READY");
  const waiting = today.filter((o) => o.status === "NEW" || o.status === "ACCEPTED");
  const nowSeeing = seeing?.token ?? (done.length ? done[done.length - 1].token : null);
  const next = today.length ? today[today.length - 1].token + 1 : 101;
  return { today, seeing, waiting, nowSeeing, next };
}

export function aheadOf(world: World, order: Order, now: number) {
  const q = queueOf(world, order.shopId, now);
  return q.today.filter((o) => o.token < order.token && (o.status === "NEW" || o.status === "ACCEPTED" || o.status === "PREPARING")).length;
}

/** Customers may cancel an order until the shop accepts it, and a booking until two hours before it. */
export function canCancel(order: Order, service: boolean, now: number) {
  if (order.status === "DELIVERED" || order.status === "CANCELLED") return false;
  if (order.status === "NEW") return true;
  return service && order.status === "ACCEPTED" && !!order.slot && order.slot - now > 2 * 3_600_000;
}

/**
 * The bill's number: the one the shop's series gave it when it was placed (26-27/142), or, for a
 * bill made before numbering began, the start of its private key, which no other bill shares.
 */
export function invoiceNo(order: Order) {
  return order.billNo ?? order.publicToken.slice(0, 8).toUpperCase();
}

/** The quietest hour to come, from the shop's past days (C32). */
export function bestTime(world: World, shop: Shop, now: number) {
  const days = world.history.filter((d) => d.shopId === shop.id);
  const hours: number[] = [];
  for (const r of parseHours(shop.hours)) for (let h = Math.floor(r.from / 60); h < Math.ceil(r.to / 60); h++) if (!hours.includes(h)) hours.push(h);
  const avg = (h: number) => (days.length ? days.reduce((s, d) => s + (d.hours[h] ?? 0), 0) / days.length : 0);
  const per = (isService(shop.kind) ? itemsOf(world, shop.id)[0]?.minutes : shop.prepMinutes) ?? 15;
  const waits = hours.map((h) => ({ h, wait: Math.max(5, Math.round((avg(h) * per) / 2 / 5) * 5) }));
  const nowHour = Math.floor(((now + IST_OFFSET_MS) % 86_400_000) / 3_600_000);
  const later = waits.filter((w) => w.h >= nowHour);
  const pool = later.length ? later : waits;
  const best = pool.length ? pool.reduce((a, b) => (b.wait < a.wait ? b : a), pool[0]) : null;
  const worst = waits.length ? waits.reduce((a, b) => (b.wait > a.wait ? b : a), waits[0]) : null;
  const max = Math.max(...waits.map((w) => w.wait), 1);
  return { days: days.length, waits, best, worst, max, nowHour, today: later.length > 0 };
}

/** A UPI payment link: opens the UPI apps on the phone with the amount filled in (as the website's checkout builds it). */
export function upiLink(shop: Pick<Shop, "upi" | "name">, order: Pick<Order, "total" | "token" | "publicToken">) {
  const params = [
    ["pa", shop.upi],
    ["pn", shop.name],
    ["am", (order.total / 100).toFixed(2)],
    ["cu", "INR"],
    ["tn", `Order ${order.token} at ${shop.name}`],
    ["tr", order.publicToken],
  ];
  return `upi://pay?${params.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%20/g, "+")}`).join("&")}`;
}

/**
 * What a scanned QR code (or a typed link or shop code) opens: a shop page by its link name, or
 * an order's tracking page. Accepts https://www.vyapaarmate.com/s/sri-sai-tiffins, /o/<key>,
 * /booking/<key>, a bare "sri-sai-tiffins", or a UPI QR (refused: pay inside the shop's page).
 */
export type ScanTarget = { kind: "shop"; slug: string } | { kind: "order"; key: string } | { kind: "pay" } | { kind: "unknown" };

export function readScan(raw: string): ScanTarget {
  const text = raw.trim();
  if (!text) return { kind: "unknown" };
  if (/^upi:/i.test(text)) return { kind: "pay" };
  let path = text;
  const url = text.match(/^https?:\/\/([^/?#]+)(\/[^?#]*)?/i);
  if (url) {
    if (!/(^|\.)vyapaarmate\.(com|in)$|^localhost(:\d+)?$/i.test(url[1])) return { kind: "unknown" };
    path = url[2] ?? "/";
  } else if (/^(www\.)?vyapaarmate\.(com|in)\//i.test(text)) {
    path = text.slice(text.indexOf("/"));
  }
  const parts = path.split("/").filter(Boolean).map(safeDecode);
  if (parts[0] === "s" && parts[1]) return { kind: "shop", slug: parts[1].toLowerCase() };
  if ((parts[0] === "o" || parts[0] === "booking") && parts[1]) return { kind: "order", key: parts[1] };
  if (parts.length === 1 && /^[a-z0-9][a-z0-9-]{1,60}$/i.test(parts[0]) && !url) return { kind: "shop", slug: parts[0].toLowerCase() };
  return { kind: "unknown" };
}

function safeDecode(part: string) {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
