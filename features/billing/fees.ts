/**
 * VyapaarMate's per-order fees (docs/fees-and-trust.md), shared by the sync model, the screens and
 * the server so every place shows and charges the same amounts.
 *
 * - Customers pay a handling fee on each order or booking they make through VyapaarMate (the link,
 *   the QR or the app). It is a line of its own on the bill, outside the shop's GST, and reaches us
 *   through the shop, which takes it with the order.
 * - Businesses pay a fee for each such order or booking that is completed.
 * - Walk-in counter bills and orders the shop types in itself are free: that is the shop's own till.
 * - Nothing is charged for orders cancelled before completion, not collected, or refunded.
 *
 * Both fees come out of the business's prepaid VyapaarMate balance when an order completes, so
 * there is never money to chase. When the balance can't cover the next orders, new online orders
 * pause (counter billing keeps working) until it is topped up.
 * Amounts include GST.
 */

export const CUSTOMER_FEE = 500; // ₹5
export const BUSINESS_FEE = 1000; // ₹10
/** Orders of less than this pay no customer fee (0: every order pays it). */
export const CUSTOMER_FEE_FROM = 0;
/** What one completed online order takes from the balance. */
export const FEE_PER_ORDER = CUSTOMER_FEE + BUSINESS_FEE;
/** Free credit for each newly approved business, so its first orders need no top-up. */
export const WELCOME_CREDIT = 15_000; // ₹150, ten orders
/** Warn the owner when the balance covers fewer orders than this. */
export const LOW_BALANCE_ORDERS = 10;
/** Smallest top-up. */
export const MIN_TOPUP = 10_000; // ₹100
export const TOPUP_CHOICES = [30_000, 60_000, 150_000, 300_000];

export type OrderSource = "app" | "counter";

/** The customer's handling fee for an order of this value through VyapaarMate. */
export function customerFee(source: OrderSource, itemsAfterDiscount: number) {
  if (source !== "app") return 0;
  return itemsAfterDiscount >= CUSTOMER_FEE_FROM ? CUSTOMER_FEE : 0;
}

/** The business's balance as the shop row carries it (private to the business and the team). */
export interface FeeState {
  balance: number;
  /** Online orders not completed yet, each of which may still take FEE_PER_ORDER. */
  open: number;
  /** New online orders are paused until a top-up. */
  paused: boolean;
}

/** What the balance can still cover after the orders already in progress. */
export const feeRoom = (f: Pick<FeeState, "balance" | "open">) => f.balance - f.open * FEE_PER_ORDER;
/** Pause when the balance can't cover in-progress orders plus one more. */
export const shouldPause = (f: Pick<FeeState, "balance" | "open">) => feeRoom(f) < FEE_PER_ORDER;
export const ordersLeft = (f: Pick<FeeState, "balance" | "open">) => Math.max(0, Math.floor(feeRoom(f) / FEE_PER_ORDER));

/** Whether an order owes its fees now: made through VyapaarMate and handed over or paid (or the customer says they collected it), and not refunded. */
export function owes(order: { source?: OrderSource; status: string; pay: string; disputed?: boolean }) {
  if (order.source !== "app") return false;
  if (order.pay === "REFUNDED") return false;
  return order.status === "DELIVERED" || order.pay === "COMPLETED" || !!order.disputed;
}
