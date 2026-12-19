import { customerFee } from "@/features/billing/fees";
/**
 * Customer-side reading of the demo data: finding shops, items, orders and bookings by the keys
 * the URLs carry, and pricing a cart exactly the way `order.place` will. No React here, so the
 * route files can use the same lookups on the server (shops and items come from the seed there).
 */
import { seedWorld } from "@/features/sync/seed";
import { inr, time } from "@/features/sync/format";
import { dayHours } from "@/features/hours";
import { gstRateOf, inSection, isService, istDay, onMenu, IST_OFFSET_MS, type Category, type Item, type Offer, type Order, type OrderStatus, type OrderType, type Shop, type ShopKind, type World } from "@/features/sync/model";
import { findOffer, offerDiscount, offerProblem, usesBy } from "@/features/sync/offers";

/** Shops, sections and items as the seed starts them: what the server can know about a shop. */
let seedCache: World | null = null;
export function seedCatalog(): World {
  if (!seedCache) seedCache = seedWorld(0);
  return seedCache;
}

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export function shopBySlug(world: World, slug: string): Shop | null {
  return Object.values(world.shops).find((s) => s.slug === slug) ?? null;
}

/**
 * A sample shop, for a server page's title and layout. Once the site runs on real data the sample
 * shops live only in the demo's browser, so the server knows none and the page picks its layout
 * after the shop loads (ByKind).
 */
export function sampleShop(slug: string): Shop | null {
  return process.env.NEXT_PUBLIC_SYNC_MODE === "remote" ? null : shopBySlug(seedCatalog(), slug);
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

/** An item from its URL key: the slug of its name ("masala-dosa") or its id. */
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

export const isActive = (order: Order) => order.status !== "DELIVERED" && order.status !== "CANCELLED";

// ---------- Words ----------

export const kindWord: Record<ShopKind, string> = {
  tiffin: "Tiffin centre",
  kitchen: "Kitchen",
  bakery: "Bakery",
  kirana: "Kirana",
  salon: "Salon",
  clinic: "Clinic"
};

export const kindShort: Record<ShopKind, string> = {
  tiffin: "Tiffins",
  kitchen: "Kitchen",
  bakery: "Bakery",
  kirana: "Kirana",
  salon: "Salon",
  clinic: "Clinic"
};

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

export function typesChip(shop: Shop) {
  return orderTypes(shop)
    .map((t) => (t.type === "DINE_IN" ? "dine-in" : t.label.toLowerCase()))
    .join(", ")
    .replace(/^./, (c) => c.toUpperCase());
}

export function typePhrase(type: OrderType) {
  return { PICKUP: "pickup", DINE_IN: "eat here", DELIVERY: "delivery", SERVICE_AT_LOCATION: "at the shop" }[type];
}

/** What the customer sees for each order step. */
export function stepWord(kind: ShopKind, status: OrderStatus, type: OrderType) {
  if (isService(kind)) {
    return { NEW: "Booking sent", ACCEPTED: kind === "clinic" ? "Confirmed by the clinic" : "Confirmed by the salon", PREPARING: kind === "clinic" ? "With the doctor" : "In the chair", READY: "Ready", DELIVERED: "Done", CANCELLED: "Cancelled" }[status];
  }
  const ready = type === "DELIVERY" ? "On its way" : type === "DINE_IN" ? "Ready to serve" : kind === "kirana" ? "Packed, ready for pickup" : "Ready for pickup";
  const done = type === "DELIVERY" ? "Delivered" : type === "DINE_IN" ? "Served" : "Picked up";
  return { NEW: "Order sent", ACCEPTED: "Accepted by the shop", PREPARING: kind === "kirana" ? "Being packed" : "Being prepared", READY: ready, DELIVERED: done, CANCELLED: "Cancelled" }[status];
}

/** The steps an order goes through, for the tracking list. */
export function stepsFor(kind: ShopKind): OrderStatus[] {
  if (isService(kind)) return ["NEW", "ACCEPTED", "PREPARING", "DELIVERED"];
  return ["NEW", "ACCEPTED", "PREPARING", "READY", "DELIVERED"];
}

/** Chip tone and words for an order's state in lists. */
export function statusChip(shop: Shop, order: Order): { tone: string; text: string } {
  if (order.status === "CANCELLED") return { tone: "bad", text: "Cancelled" };
  if (order.status === "DELIVERED") return { tone: "", text: stepWord(shop.kind, "DELIVERED", order.type) };
  if (order.status === "NEW") return { tone: "wait", text: isService(shop.kind) ? "Waiting to confirm" : "Waiting to accept" };
  if (order.status === "READY") return { tone: "ok", text: stepWord(shop.kind, "READY", order.type) };
  return { tone: "ok", text: stepWord(shop.kind, order.status, order.type) };
}

// ---------- Hours ----------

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

/** Epoch ms for a minute of a given IST day (YYYY-MM-DD). */
export function atIST(day: string, minutes: number) {
  return Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS + minutes * 60_000;
}

export function istDayOf(at: number) {
  return IST(at).toISOString().slice(0, 10);
}

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" });
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
export const longDate = (at: number) => longDay.format(at).replace(",", "");
export const shortDate = (at: number) => shortDay.format(at).replace(",", "");
export const dayMonth = (at: number) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(at);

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
    const used = offer && /^[6-9]\d{9}$/.test(phone) ? usesBy(world.orders, shop.id, phone, offer.code) : undefined;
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
    problem: out.find((l) => l.problem)?.problem ?? null
  };
}

/** "Masala dosa ×2, Filter coffee ×1" */
export function linesText(lines: { name: string; qty: number }[], max = 3) {
  const shown = lines.slice(0, max).map((l) => `${l.name} ×${l.qty}`);
  return lines.length > max ? `${shown.join(", ")} and ${lines.length - max} more` : shown.join(", ");
}

export function readyAt(shop: Shop, order: Order) {
  return time(order.createdAt + shop.prepMinutes * 60_000);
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

/**
 * The bill's number: the one the shop's series gave it when it was placed (26-27/142), or, for a
 * bill made before numbering began, the start of its private key, which no other bill shares.
 */
export function invoiceNo(order: Order) {
  return order.billNo ?? order.publicToken.slice(0, 8).toUpperCase();
}
