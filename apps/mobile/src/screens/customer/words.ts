import { time } from "@shared/sync/format";
import { isService, type Order, type OrderStatus, type OrderType, type Shop, type ShopKind, type World } from "@shared/sync/model";

/**
 * Customer-side words and lookups, as the website's screens/shop/parts/data.ts has them. Pure
 * functions: candidates to move into features/ so both share one copy.
 */

export const isActive = (order: Pick<Order, "status">) => order.status !== "DELIVERED" && order.status !== "CANCELLED";

/** What the customer sees for each order step. */
export function stepWord(kind: ShopKind, status: OrderStatus, type: OrderType) {
  if (isService(kind)) {
    return { NEW: "Booking sent", ACCEPTED: kind === "clinic" ? "Confirmed by the clinic" : "Confirmed by the salon", PREPARING: kind === "clinic" ? "With the doctor" : "In the chair", READY: "Ready", DELIVERED: "Done", CANCELLED: "Cancelled" }[status];
  }
  const ready = type === "DELIVERY" ? "On its way" : type === "DINE_IN" ? "Ready to serve" : kind === "kirana" ? "Packed, ready for pickup" : "Ready for pickup";
  const done = type === "DELIVERY" ? "Delivered" : type === "DINE_IN" ? "Served" : "Picked up";
  return { NEW: "Order sent", ACCEPTED: "Accepted by the shop", PREPARING: kind === "kirana" ? "Being packed" : "Being prepared", READY: ready, DELIVERED: done, CANCELLED: "Cancelled" }[status];
}

export function readyAt(shop: Shop, order: Order) {
  return time(order.createdAt + shop.prepMinutes * 60_000);
}

/** The live order card's headline and line (CA06), from the tracking page's words (C12). */
export function liveWords(shop: Shop, order: Order): { big: string; line: string } {
  switch (order.status) {
    case "NEW":
      return { big: isService(shop.kind) ? "Waiting to confirm" : "Waiting to accept", line: `${shop.name} usually answers within a few minutes` };
    case "ACCEPTED":
    case "PREPARING":
      return { big: stepWord(shop.kind, order.status, order.type), line: order.type === "DELIVERY" ? `Ready about ${readyAt(shop, order)}, then on its way` : `Ready about ${order.slot ? time(order.slot) : readyAt(shop, order)}` };
    case "READY":
      return { big: stepWord(shop.kind, "READY", order.type), line: order.type === "DELIVERY" ? "Keep your phone near you" : `Show token ${order.token} at the counter` };
    default:
      return { big: stepWord(shop.kind, order.status, order.type), line: "" };
  }
}

/** "Masala dosa ×2, Filter coffee ×1" */
export function linesText(lines: { name: string; qty: number }[], max = 3) {
  const shown = lines.slice(0, max).map((l, i) => `${i ? l.name.charAt(0).toLowerCase() + l.name.slice(1) : l.name} ×${l.qty}`);
  return lines.length > max ? `${shown.join(", ")} and ${lines.length - max} more` : shown.join(", ");
}

/** This customer's orders and bookings, newest first: by the phone they proved. */
export function ordersOf(world: World, phone: string | null) {
  if (!phone) return [];
  return Object.values(world.orders)
    .filter((o) => o.phone === phone)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** "Good morning" by the time of day in India. */
export function greeting(now: number) {
  const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(now)) % 24;
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
