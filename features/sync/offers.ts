import type { Offer, Order, Paise } from "./model";
import { inr } from "./format";

/**
 * Offer codes, one set of rules for every place that shows or takes them: the owner's offer screens
 * on the website and the phone, the shop page, the cart and checkout, the order model (which the
 * server runs too), bills and Mitra. An offer is a percent or a flat rupee amount off, from a
 * minimum order, optionally between two days (India) and a number of times per customer.
 */

const DAY_MONTH = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
/** "2026-12-20" -> "20 Dec". */
export const offerDay = (day: string) => DAY_MONTH.format(Date.parse(`${day}T12:00:00Z`));
export const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** "15% off" or "₹50 off". */
export const offerAmount = (o: Pick<Offer, "percent" | "rupees">) => (o.rupees ? `${inr(o.rupees)} off` : `${o.percent}% off`);

/** What a customer gets, when and how often: "₹50 off orders of ₹300 or more, until 20 Dec, once per customer". */
export function offerWords(o: Pick<Offer, "percent" | "rupees" | "minOrder" | "starts" | "ends" | "perCustomer">, today: string) {
  const min = o.minOrder > 0 ? ` orders of ${inr(o.minOrder)} or more` : " any order";
  const when =
    o.starts && o.starts > today
      ? o.ends === o.starts
        ? `, on ${offerDay(o.starts)}`
        : `, from ${offerDay(o.starts)}${o.ends ? ` to ${offerDay(o.ends)}` : ""}`
      : o.ends
        ? `, until ${offerDay(o.ends)}`
        : "";
  const per = o.perCustomer ? `, ${o.perCustomer === 1 ? "once" : `${o.perCustomer} times`} per customer` : "";
  return `${offerAmount(o)}${min}${when}${per}`;
}

/** on: customers can use it today; later: not started; ended: past its last day; off: switched off. */
export function offerState(o: Pick<Offer, "active" | "starts" | "ends">, today: string): "on" | "off" | "later" | "ended" {
  if (o.ends && today > o.ends) return "ended";
  if (!o.active) return "off";
  if (o.starts && today < o.starts) return "later";
  return "on";
}

/** The money an offer takes off a subtotal: a percent rounded to the rupee, or a flat amount, never more than the subtotal. */
export function offerDiscount(o: Pick<Offer, "percent" | "rupees">, subtotal: Paise) {
  return o.rupees ? Math.min(o.rupees, subtotal) : Math.round((subtotal * o.percent) / 100 / 100) * 100;
}

export const findOffer = (offers: Record<string, Offer>, shopId: string, code: string) => {
  const upper = code.trim().toUpperCase();
  return Object.values(offers).find((o) => o.shopId === shopId && o.code === upper);
};

/** Orders this phone already placed at the shop with the code; cancelled ones don't count. */
export function usesBy(orders: Record<string, Order>, shopId: string, phone: string, code: string) {
  return Object.values(orders).filter((o) => o.shopId === shopId && o.phone === phone && o.offerCode === code && o.status !== "CANCELLED").length;
}

/**
 * Why a code can't be used on this order, or null. `used`: the customer's earlier orders with it,
 * when known (the order model always knows; a cart before the phone is typed doesn't).
 */
export function offerProblem(o: Offer | undefined, code: string, shopName: string, subtotal: Paise, today: string, used?: number): string | null {
  const upper = code.trim().toUpperCase();
  if (!o) return `The code ${upper} is not active at ${shopName}.`;
  const state = offerState(o, today);
  if (state === "ended") return `${o.code} ended on ${offerDay(o.ends as string)}.`;
  if (state === "off") return `The code ${upper} is not active at ${shopName}.`;
  if (state === "later") return `${o.code} starts on ${offerDay(o.starts as string)}.`;
  if (subtotal < o.minOrder) return `${o.code} works on orders of ${inr(o.minOrder)} or more.`;
  if (o.perCustomer && used !== undefined && used >= o.perCustomer) return o.perCustomer === 1 ? `You've already used ${o.code}.` : `You've already used ${o.code} ${o.perCustomer} times.`;
  return null;
}

/** The offer a shop page and cart suggest: on today, most used first. */
export function shownOffer(offers: Record<string, Offer>, shopId: string, today: string) {
  return Object.values(offers)
    .filter((o) => o.shopId === shopId && offerState(o, today) === "on")
    .sort((a, b) => b.uses - a.uses || a.code.localeCompare(b.code))[0];
}

/** Money the code took off orders in the last 14 days (the orders an owner's device holds). */
export function offerGiven(orders: Record<string, Order>, o: Pick<Offer, "shopId" | "code">, now: number) {
  const from = now - 14 * 86_400_000;
  return Object.values(orders)
    .filter((x) => x.shopId === o.shopId && x.offerCode === o.code && x.status !== "CANCELLED" && x.createdAt >= from)
    .reduce((s, x) => s + x.discount, 0);
}
