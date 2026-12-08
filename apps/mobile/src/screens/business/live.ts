import { istDay, type Order, type OrderStatus, type OrderType, type World } from "@shared/sync/model";
import type { ChipTone } from "@/ui";

/**
 * Counter words and lookups, as the website's screens/console/parts/live.tsx has them. Pure
 * functions: candidates to move into features/ so both share one copy.
 */

export function shopOrders(world: World, shopId: string) {
  return Object.values(world.orders).filter((o) => o.shopId === shopId);
}

export function isToday(at: number, now: number) {
  return now > 0 && istDay(at) === istDay(now);
}

export function typeWord(type: OrderType) {
  return { PICKUP: "Pickup", DINE_IN: "Eat here", DELIVERY: "Delivery", SERVICE_AT_LOCATION: "At the shop" }[type];
}

export function payChip(order: Pick<Order, "pay" | "method">): { tone: ChipTone; text: string } {
  if (order.pay === "COMPLETED") return order.method === "UPI" ? { tone: "ok", text: "UPI confirmed" } : order.method === "ONLINE" ? { tone: "ok", text: "Paid online" } : { tone: "ok", text: "Cash" };
  if (order.pay === "REFUNDED") return { tone: "bad", text: "Refunded" };
  if (order.pay === "FAILED") return { tone: "bad", text: "Payment failed" };
  return order.method === "UPI" ? { tone: "wait", text: "UPI being paid" } : order.method === "ONLINE" ? { tone: "wait", text: "Paying online" } : { tone: "wait", text: "Pay at counter" };
}

/** Status words from the counter boards. */
export function statusChip(order: Pick<Order, "status" | "type">): { tone: ChipTone; text: string } {
  switch (order.status) {
    case "NEW":
      return { tone: "new", text: "New" };
    case "ACCEPTED":
      return { tone: "wait", text: "Accepted" };
    case "PREPARING":
      return { tone: "wait", text: "Preparing" };
    case "READY":
      return { tone: "ok", text: "Ready" };
    case "DELIVERED":
      return { tone: "plain", text: order.type === "DINE_IN" ? "Served" : order.type === "DELIVERY" ? "Delivered" : "Handed over" };
    default:
      return { tone: "bad", text: "Cancelled" };
  }
}

/** The next step at the counter: accept, mark ready, hand over. */
export function counterStep(order: Pick<Order, "status" | "type">): { to: OrderStatus; label: string; tone: "signal" | "out" | "ink" } | null {
  switch (order.status) {
    case "NEW":
      return { to: "ACCEPTED", label: "Accept order", tone: "signal" };
    case "ACCEPTED":
    case "PREPARING":
      return order.type === "DINE_IN" ? { to: "DELIVERED", label: "Mark served", tone: "out" } : { to: "READY", label: "Mark ready", tone: "out" };
    case "READY":
      return { to: "DELIVERED", label: order.type === "DELIVERY" ? "Mark delivered" : "Handed over", tone: "ink" };
    default:
      return null;
  }
}

export const itemsText = (order: Pick<Order, "lines">) => order.lines.map((l) => `${l.name} ×${l.qty}`).join(", ");

export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

/** "just now", "4 min", "1 hr 5 min": how long ago, for counter cards. */
export function mins(at: number, now: number) {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - at) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} hr ${m % 60} min`;
}

/** Money that reached the shop today (refunds taken out). */
export function moneyToday(world: World, shopId: string, now: number) {
  let total = 0;
  for (const p of Object.values(world.payments)) if (p.shopId === shopId && p.status === "COMPLETED" && isToday(p.at, now)) total += p.amount;
  return total;
}
