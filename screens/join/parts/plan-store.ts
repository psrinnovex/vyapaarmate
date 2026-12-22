"use client";

import { createStore } from "./store";
import { FOUNDING_PRO_MONTHLY, MONTHLY_PRICE, periodEnd } from "@/features/billing/plans";

/** The demo shop's plan, shared by Plan and billing, Change plan, Cancel and the payment screens. */
export interface PlanState {
  current: "pro-founding" | "pro" | "growth" | "free";
  cycle: "month" | "year";
  /** Founding 100: Pro is free until this day. */
  freeUntil: string;
  /** What happens when the free period or the paid month ends. */
  after: "keep" | "free";
  paidAt: number | null;
  nextCharge: number | null;
}

export const planStore = createStore<PlanState>("vm.plan.v1", {
  current: "pro-founding",
  cycle: "month",
  freeUntil: "26 Feb 2027",
  after: "keep",
  paidAt: null,
  nextCharge: null
});

export const PLAN_NAMES: Record<PlanState["current"], string> = { "pro-founding": "Pro", pro: "Pro", growth: "Growth", free: "Free" };

/** Monthly price before GST, in paise; yearly is ten months (two free). */
const planPrice = (plan: "growth" | "pro") => (plan === "growth" ? MONTHLY_PRICE.growth : FOUNDING_PRO_MONTHLY);

export function priceFor(plan: "growth" | "pro", cycle: number) {
  const base = planPrice(plan) * (cycle === 1 ? 10 : 1);
  const gst = Math.round(base * 0.18);
  return { base, gst, total: base + gst };
}

const longDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long" });
export const dayMonth = (at: number) => longDate.format(at);

/** The end of a paid period that starts at `at`, on India's calendar. */
export const addPeriod = (at: number, cycle: "month" | "year") => periodEnd(at, cycle);
