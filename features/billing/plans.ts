/**
 * VyapaarMate's plans, prices and limits (docs/strategy/pricing-model.md), shared by the server,
 * the website and the phone apps. Prices are in paise, before 18% GST. A year costs ten months.
 */

import { platformFacts } from "../platform";

export type PlanId = "free" | "growth" | "pro";
export type PaidPlan = Exclude<PlanId, "free">;
export type Cycle = "month" | "year";
/** How a paid plan is renewed: a fresh UPI payment each period, or a UPI AutoPay mandate. */
export type Renewal = "once" | "autopay";

export const PLAN_NAMES: Record<PlanId, string> = { free: "Free", growth: "Growth", pro: "Pro" };
export const PLAN_RANK: Record<PlanId, number> = { free: 0, growth: 1, pro: 2 };

/** The prices VyapaarMate started with; the team can change them (team console, Settings). */
const FIRST_PRICE: Record<PaidPlan, number> = { growth: 19_900, pro: 49_900 };

/** List price a month before GST at a moment: the newest change that has started. */
export function monthlyPrice(plan: PaidPlan, at = Date.now()): number {
  return platformFacts().prices.findLast((change) => change.from <= at)?.[plan] ?? FIRST_PRICE[plan];
}

/** The change of prices still to start, if one is planned. */
export const nextPrices = (now = Date.now()) => platformFacts().prices.find((change) => change.from > now) ?? null;

/** "From 21 January 2027: Growth ₹249 and Pro ₹599 a month, before GST", while a change of prices is planned. */
export function nextPricesLine(now = Date.now()): string | null {
  const next = nextPrices(now);
  if (!next) return null;
  const day = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric" }).format(next.from);
  return `From ${day}: Growth ${rupees(next.growth)} and Pro ${rupees(next.pro)} a month, before GST`;
}

/** List price a month right now, before GST. */
export const MONTHLY_PRICE: Record<PaidPlan, number> = {
  get growth() {
    return monthlyPrice("growth");
  },
  get pro() {
    return monthlyPrice("pro");
  }
};
/** Founding 100 shops that stay on Pro after their free three months pay this, locked for 12 months. */
export const FOUNDING_PRO_MONTHLY = 29_900;
export const GST_RATE = 0.18;
/** SAC for software as a service (information technology design and development services). */
export const SAC = "998314";

/** Extras on Growth and Pro, a month before GST. */
export const ADDON_PRICE = { seat: 2_900, screen: 4_900, tablet: 4_900, outlet: 19_900 } as const;
export type Addon = keyof typeof ADDON_PRICE;
export type Addons = Partial<Record<Addon, number>>;
export const ADDON_NAMES: Record<Addon, string> = { seat: "Extra staff phone", screen: "Extra counter screen", tablet: "Extra kitchen tablet", outlet: "Extra outlet" };

export const FOUNDING = {
  seats: 100,
  regions: { bengaluru: 50, "andhra-pradesh": 50 } as Record<string, number>,
  /** Pro is free for this many calendar months from the day a business registers (server/billing grantFounding). */
  months: 3,
  /** About as long as `months`, for apps that read days. */
  days: 90,
  /** Reminders before the free period ends, in days. */
  reminders: [30, 15, 3],
  lockMonths: 12
} as const;

/** Reminders before a paid period ends (pay-once renewals), in days. */
export const RENEWAL_REMINDERS = [7, 3, 1] as const;
/**
 * An AutoPay renewal is raised this many days before the period ends, for the bank to take on the
 * day it ends: the gateway must tell the payer at least 24 hours before the debit.
 */
export const AUTOPAY_LEAD_DAYS = 3;
/** Days a shop keeps its paid plan after a missed renewal, before it moves to Free. */
export const GRACE_DAYS = 7;
/** A checkout link stays open this long. */
export const CHECKOUT_MINUTES = 30;

export interface Limits {
  ordersPerMonth: number;
  items: number;
  staffSeats: number;
  counterScreens: number;
  kitchenTablets: number;
  doctors: number;
  customers: number;
  offers: boolean;
  autoWhatsApp: boolean;
  /** Bills follow the shop's GST settings on every plan: a registered shop must give tax invoices. */
  gstInvoices: boolean;
  autoConfirm: boolean;
  campaigns: boolean;
  removeBadge: boolean;
  mitraQuestions: number;
  /** Businesses one owner may run, counted across all of them; the best plan among them decides (features/sync/businesses). */
  businesses: number;
}

const UNLIMITED = Number.POSITIVE_INFINITY;

export const LIMITS: Record<PlanId, Limits> = {
  free: { ordersPerMonth: 100, items: 50, staffSeats: 0, counterScreens: 1, kitchenTablets: 0, doctors: 1, customers: 200, offers: false, autoWhatsApp: false, gstInvoices: true, autoConfirm: true, campaigns: false, removeBadge: false, mitraQuestions: 10, businesses: 1 },
  growth: { ordersPerMonth: 1_500, items: UNLIMITED, staffSeats: 3, counterScreens: 1, kitchenTablets: 1, doctors: 2, customers: UNLIMITED, offers: true, autoWhatsApp: true, gstInvoices: true, autoConfirm: true, campaigns: false, removeBadge: true, mitraQuestions: 100, businesses: 3 },
  pro: { ordersPerMonth: UNLIMITED, items: UNLIMITED, staffSeats: 10, counterScreens: 3, kitchenTablets: 2, doctors: 5, customers: UNLIMITED, offers: true, autoWhatsApp: true, gstInvoices: true, autoConfirm: true, campaigns: true, removeBadge: true, mitraQuestions: UNLIMITED, businesses: 10 }
};

/** Limits with paid extras added (extras only apply on Growth and Pro). */
export function limitsWith(plan: PlanId, addons: Addons = {}): Limits {
  const base = LIMITS[plan];
  if (plan === "free") return base;
  return {
    ...base,
    staffSeats: base.staffSeats + (addons.seat ?? 0),
    counterScreens: base.counterScreens + (addons.screen ?? 0),
    kitchenTablets: base.kitchenTablets + (addons.tablet ?? 0)
  };
}

export interface Price {
  /** Before GST. */
  base: number;
  gst: number;
  total: number;
}

export const withGst = (base: number): Price => {
  const gst = Math.round(base * GST_RATE);
  return { base, gst, total: base + gst };
};

/** The plan's own price for one period, before extras (founding shops keep their locked Pro price). */
export function planPrice(plan: PaidPlan, cycle: Cycle, opts: { foundingLocked?: boolean; at?: number } = {}): number {
  const monthly = plan === "pro" && opts.foundingLocked ? FOUNDING_PRO_MONTHLY : monthlyPrice(plan, opts.at);
  return cycle === "year" ? monthly * 10 : monthly;
}

/** Extras for one period, before GST. */
export function addonsPrice(addons: Addons, cycle: Cycle): number {
  const monthly = (Object.keys(ADDON_PRICE) as Addon[]).reduce((sum, key) => sum + ADDON_PRICE[key] * Math.max(0, Math.floor(addons[key] ?? 0)), 0);
  return cycle === "year" ? monthly * 10 : monthly;
}

/** "₹1,234.50" from paise, with Indian digit grouping. */
export function rupees(paise: number): string {
  const sign = paise < 0 ? "−" : "";
  const abs = Math.abs(Math.round(paise));
  const whole = Math.floor(abs / 100).toLocaleString("en-IN");
  const part = abs % 100;
  return `${sign}₹${whole}${part ? `.${String(part).padStart(2, "0")}` : ""}`;
}

/** India's time is UTC+05:30 all year (no daylight saving), so calendar maths shifts by this. */
const IST_MS = 330 * 60 * 1000;

/** The end of a period that starts at `from` (same day next month or year, in India's time). */
export function periodEnd(from: number, cycle: Cycle): number {
  return cycle === "year" ? monthsLater(from, 12) : monthsLater(from, 1);
}

export const DAY = 24 * 60 * 60 * 1000;

/** The same day of the month `months` calendar months later in India (31 Jan + 3 months is 30 April). */
export function monthsLater(from: number, months: number): number {
  const d = new Date(from + IST_MS);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // 31 Jan + 1 month is the last day of February, not 3 March.
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.getTime() - IST_MS;
}
