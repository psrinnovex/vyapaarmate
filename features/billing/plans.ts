/**
 * VyapaarMate's plans, prices and limits (docs/strategy/pricing-model.md), shared by the server,
 * the website and the phone apps. Prices are in paise, before 18% GST. A year costs ten months.
 */

export type PlanId = "free" | "growth" | "pro";
export type PaidPlan = Exclude<PlanId, "free">;
export type Cycle = "month" | "year";
/** How a paid plan is renewed: a fresh UPI payment each period, or a UPI AutoPay mandate. */
export type Renewal = "once" | "autopay";

export const PLAN_NAMES: Record<PlanId, string> = { free: "Free", growth: "Growth", pro: "Pro" };
export const PLAN_RANK: Record<PlanId, number> = { free: 0, growth: 1, pro: 2 };

/** List price a month, before GST. */
export const MONTHLY_PRICE: Record<PaidPlan, number> = { growth: 19_900, pro: 49_900 };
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
  /** Pro is free for this many calendar months from approval (shops granted earlier keep their own end date). */
  months: 3,
  /** About as long as `months`, for apps that read days. */
  days: 90,
  /** Reminders before the free period ends, in days. */
  reminders: [30, 15, 3],
  lockMonths: 12
} as const;

/** Reminders before a paid period ends (pay-once renewals), in days. */
export const RENEWAL_REMINDERS = [7, 3, 1] as const;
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
}

const UNLIMITED = Number.POSITIVE_INFINITY;

export const LIMITS: Record<PlanId, Limits> = {
  free: { ordersPerMonth: 100, items: 50, staffSeats: 0, counterScreens: 1, kitchenTablets: 0, doctors: 1, customers: 200, offers: false, autoWhatsApp: false, gstInvoices: true, autoConfirm: true, campaigns: false, removeBadge: false, mitraQuestions: 10 },
  growth: { ordersPerMonth: 1_500, items: UNLIMITED, staffSeats: 3, counterScreens: 1, kitchenTablets: 1, doctors: 2, customers: UNLIMITED, offers: true, autoWhatsApp: true, gstInvoices: true, autoConfirm: true, campaigns: false, removeBadge: true, mitraQuestions: 100 },
  pro: { ordersPerMonth: UNLIMITED, items: UNLIMITED, staffSeats: 10, counterScreens: 3, kitchenTablets: 2, doctors: 5, customers: UNLIMITED, offers: true, autoWhatsApp: true, gstInvoices: true, autoConfirm: true, campaigns: true, removeBadge: true, mitraQuestions: UNLIMITED }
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
export function planPrice(plan: PaidPlan, cycle: Cycle, opts: { foundingLocked?: boolean } = {}): number {
  const monthly = plan === "pro" && opts.foundingLocked ? FOUNDING_PRO_MONTHLY : MONTHLY_PRICE[plan];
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

/** The end of a period that starts at `from` (same day next month or year, in India's time). */
export function periodEnd(from: number, cycle: Cycle): number {
  const d = new Date(from);
  if (cycle === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else {
    const day = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() + 1);
    // 31 Jan + 1 month is the last day of February, not 3 March.
    if (d.getUTCDate() !== day) d.setUTCDate(0);
  }
  return d.getTime();
}

export const DAY = 24 * 60 * 60 * 1000;

/** The same day of the month `months` calendar months later (31 Jan + 3 months is 30 April). */
export function monthsLater(from: number, months: number): number {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.getTime();
}
