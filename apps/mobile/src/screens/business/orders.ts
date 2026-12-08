import { inr, time } from "@shared/sync/format";
import { istDay, type Mutation, type Order, type OrderStatus, type SyncEvent, type World } from "@shared/sync/model";
import { itemsText, shopOrders } from "./live";

/**
 * Orders board, order, cancel and past-orders rules, as the website's
 * screens/console/parts/orders.tsx and past-orders.tsx have them. Pure functions (tested).
 */

// ---------- B16 orders board ----------

export interface OrderFilter {
  label: string;
  test: (o: Order) => boolean;
  tone?: "bad";
}

/** Status segments first (the phone's columns), then the web board's filters. */
export const FILTERS: OrderFilter[] = [
  { label: "All", test: () => true },
  { label: "New", test: (o) => o.status === "NEW" },
  { label: "Preparing", test: (o) => o.status === "ACCEPTED" || o.status === "PREPARING" },
  { label: "Ready", test: (o) => o.status === "READY" },
  { label: "Done", test: (o) => o.status === "DELIVERED" },
  { label: "Pickup", test: (o) => o.type === "PICKUP" },
  { label: "Eat here", test: (o) => o.type === "DINE_IN" },
  { label: "Pay at counter", test: (o) => o.method === "CASH" && o.pay === "PENDING" },
  { label: "Cancelled", test: (o) => o.status === "CANCELLED", tone: "bad" },
];

/** Token ("#141" or "141"), part of the name, or digits of the phone. */
export function matches(o: Pick<Order, "token" | "customer" | "phone">, q: string) {
  const s = q.trim().toLowerCase().replace(/^#/, "");
  if (!s) return true;
  return String(o.token).startsWith(s) || o.customer.toLowerCase().includes(s) || o.phone.includes(s.replace(/\D/g, "") || "~");
}

/** Today's orders, newest token first (the board's order). */
export function todaysOrders(world: World, shopId: string, now: number) {
  const day = istDay(now);
  return shopOrders(world, shopId)
    .filter((o) => istDay(o.createdAt) === day)
    .sort((a, b) => b.token - a.token || b.createdAt - a.createdAt);
}

/** Orders still waiting for the counter: the tab bar's count. */
export const waitingCount = (world: World, shopId: string) => shopOrders(world, shopId).filter((o) => o.status === "NEW").length;

/** The toast after a step, as on the web. */
export function stepWords(order: Pick<Order, "token" | "type">, to: OrderStatus) {
  const word = to === "ACCEPTED" ? "accepted" : to === "READY" ? "ready, customer told" : to === "DELIVERED" ? (order.type === "DINE_IN" ? "served" : "handed over") : to.toLowerCase();
  return `Order #${order.token} ${word}`;
}

/** The short label for a board row's button (the web's `short`). */
export function shortStep(order: Pick<Order, "status" | "type">) {
  if (order.status === "NEW") return "Accept";
  if (order.status === "ACCEPTED" || order.status === "PREPARING") return order.type === "DINE_IN" ? "Served" : "Ready";
  if (order.status === "READY") return order.type === "DELIVERY" ? "Delivered" : "Handed over";
  return null;
}

// ---------- B17 order ----------

export function stepAt(order: Pick<Order, "steps">, status: OrderStatus) {
  for (let i = order.steps.length - 1; i >= 0; i--) if (order.steps[i].status === status) return order.steps[i].at;
  return null;
}

export const STAGES: { status: OrderStatus; word: string }[] = [
  { status: "NEW", word: "New" },
  { status: "ACCEPTED", word: "Accepted" },
  { status: "PREPARING", word: "Preparing" },
  { status: "READY", word: "Ready" },
];

/** Where the progress bar stands: accepted orders show as preparing (as on the counter board). */
export function stageIndex(status: OrderStatus) {
  const rank = { NEW: 0, ACCEPTED: 1, PREPARING: 2, READY: 3, DELIVERED: 4, CANCELLED: -1 }[status];
  return rank === 1 ? 2 : rank;
}

/** An order a route names: its id, else today's token (#141), else null. */
export function findOrder(world: World, shopId: string, param: string): Order | null {
  const direct = world.orders[param];
  if (direct && direct.shopId === shopId) return direct;
  const token = Number(decodeURIComponent(param).replace(/^#/, ""));
  if (!token) return null;
  return shopOrders(world, shopId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .find((o) => o.token === token) ?? null;
}

/** The bill as text: Print shares it from the phone (a printer app, WhatsApp, email). */
export function billText(order: Order, shopName: string) {
  const lines = order.lines.map((l) => `${l.name} x${l.qty}  ${inr(l.price * l.qty)}`);
  return [
    shopName,
    `Order #${order.token}, ${time(order.createdAt)}`,
    order.customer,
    "",
    ...lines,
    "",
    order.discount ? `Discount  -${inr(order.discount)}` : "",
    order.gst ? `GST  ${inr(order.gst)}` : "",
    order.deliveryFee ? `Delivery  ${inr(order.deliveryFee)}` : "",
    `Total  ${inr(order.total)}`,
  ]
    .filter((line, i, all) => line !== "" || (all[i - 1] ?? "") !== "")
    .join("\n");
}

// ---------- B18 cancel ----------

export const REASONS = ["An item ran out", "The customer asked", "We're closing early", "Something else"];

export function cancelReason(index: number, other: string) {
  const text = index === REASONS.length - 1 ? other.trim() : REASONS[index];
  return text.length >= 3 ? { ok: true as const, text } : { ok: false as const, error: "Write the reason the customer will see." };
}

// ---------- B19 past orders ----------

export interface PastRow {
  id: string;
  token: number;
  at: number;
  day: string;
  customer: string;
  phone: string;
  items: string;
  type: "Pickup" | "Eat here" | "Delivery" | "At the shop";
  method: "UPI" | "Online" | "Cash";
  payment: string;
  ref: string;
  total: number;
  cancelled: boolean;
}

/**
 * Finished and cancelled orders on this phone, newest first. (The website's demo also rebuilds
 * made-up rows for earlier days from day totals; the app lists real orders only.)
 */
export function pastRows(world: World, shopId: string): PastRow[] {
  const paid = new Map(Object.values(world.payments).map((p) => [p.orderId, p]));
  return shopOrders(world, shopId)
    .filter((o) => o.status === "DELIVERED" || o.status === "CANCELLED")
    .map((o): PastRow => {
      const cancelled = o.status === "CANCELLED";
      const method = o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "Online" : "Cash";
      const pay = paid.get(o.id);
      return {
        id: o.id,
        token: o.token,
        at: o.createdAt,
        day: istDay(o.createdAt),
        customer: o.customer,
        phone: o.phone,
        items: itemsText(o),
        type: o.type === "DINE_IN" ? "Eat here" : o.type === "DELIVERY" ? "Delivery" : o.type === "SERVICE_AT_LOCATION" ? "At the shop" : "Pickup",
        method,
        payment: cancelled ? (o.pay === "REFUNDED" ? `${method}, refunded` : "Not paid") : o.pay === "COMPLETED" ? (method === "UPI" ? "UPI, confirmed" : method === "Online" ? "Online, confirmed automatically" : "Cash") : "Not paid",
        ref: pay?.ref ?? "",
        total: o.total,
        cancelled,
      };
    })
    .sort((a, b) => b.at - a.at);
}

export const RANGES = ["All days", "Today", "Yesterday", "Last 7 days"];
export const TYPES = ["All types", "Pickup", "Eat here"];
export const PAYS = ["All payments", "UPI", "Cash", "Refunded"];

export function filterPast(rows: PastRow[], f: { q: string; range: number; type: number; pay: number }, now: number) {
  const today = istDay(now);
  const yesterday = istDay(now - 86_400_000);
  const week = istDay(now - 6 * 86_400_000);
  const s = f.q.trim().toLowerCase().replace(/^#/, "");
  return rows.filter((r) => {
    if (f.range === 1 && r.day !== today) return false;
    if (f.range === 2 && r.day !== yesterday) return false;
    if (f.range === 3 && r.day < week) return false;
    if (f.type && r.type !== TYPES[f.type]) return false;
    if (f.pay === 1 && r.method === "Cash") return false; // UPI to the shop, or paid online
    if (f.pay === 2 && r.method !== "Cash") return false;
    if (f.pay === 3 && !r.cancelled) return false;
    if (!s) return true;
    return String(r.token) === s || r.customer.toLowerCase().includes(s) || (r.phone && r.phone.includes(s.replace(/\D/g, "") || "~")) || r.ref.toLowerCase().includes(s);
  });
}

export function pastTotals(rows: PastRow[]) {
  const done = rows.filter((r) => !r.cancelled);
  const sales = done.reduce((t, r) => t + r.total, 0);
  const cancelled = rows.length - done.length;
  return { orders: rows.length, sales, average: done.length ? Math.round(sales / done.length) : 0, cancelled, cancelledShare: rows.length ? ((cancelled / rows.length) * 100).toFixed(1) : "0.0" };
}

export function pastCsv(rows: PastRow[]) {
  const head = ["Token", "Date", "Time", "Customer", "Phone", "Items", "Type", "Payment", "UPI ref", "Total (Rs)", "Status"];
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = rows.map((r) => [String(r.token), r.day, time(r.at), r.customer, r.phone, r.items, r.type, r.payment, r.ref, (r.total / 100).toFixed(2), r.cancelled ? "Cancelled" : "Handed over"].map(esc).join(","));
  return [head.join(","), ...lines].join("\n");
}

// ---------- BA06 changes waiting ----------

/** A queued change in words ("Order #143 accepted", "Cash ₹120 received for #139"). */
export function changeWords(mutation: Pick<Mutation, "name" | "args">, world: World): string {
  const a = mutation.args as Record<string, unknown>;
  const order = typeof a.orderId === "string" ? world.orders[a.orderId] : undefined;
  const item = typeof a.itemId === "string" ? world.items[a.itemId] : undefined;
  const tok = order ? `#${order.token}` : "an order";
  switch (mutation.name) {
    case "order.status": {
      const status = a.status as OrderStatus;
      const word = { NEW: "new", ACCEPTED: "accepted", PREPARING: "being made", READY: "marked ready", DELIVERED: order?.type === "DINE_IN" ? "served" : "handed over", CANCELLED: "cancelled" }[status];
      return `Order ${tok} ${word}`;
    }
    case "order.cancel":
      return `Order ${tok} cancelled`;
    case "payment.record":
      return `${a.method === "UPI" ? "UPI" : a.method === "ONLINE" ? "Online" : "Cash"} ${order ? inr(order.total) : ""} received for ${tok}`.replace("  ", " ");
    case "order.place":
      return "Counter order added";
    case "item.available":
      return `${item?.name ?? "An item"} marked ${a.available ? "back in stock" : "sold out"}`;
    case "item.price":
      return `${item?.name ?? "An item"} price ${item ? `${inr(item.price)} to ` : ""}${inr(Number(a.price))}`;
    case "item.stock":
      return `${item?.name ?? "An item"} stock set to ${a.stock ?? "no limit"}`;
    case "shop.open":
      return a.open ? "Taking orders again" : "New orders paused";
    default:
      return mutation.name.replace(".", " ");
  }
}

/** This device's changes the server confirmed today (the "Sent earlier today" list). */
export function sentToday(recent: SyncEvent[], device: string, now: number) {
  const day = istDay(now);
  return recent.filter((e) => e.by === device && e.summary && istDay(e.at) === day).sort((a, b) => b.at - a.at);
}
