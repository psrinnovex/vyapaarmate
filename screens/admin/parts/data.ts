import type { Shop, ShopKind } from "@/features/sync/model";
import { FOUNDING } from "@/features/billing/plans";

/** Shared words and helpers for the team console. Every number on it comes from real synced data. */

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const KIND_LABEL: Record<ShopKind, string> = {
  tiffin: "Tiffin centre",
  kitchen: "Cloud kitchen",
  bakery: "Bakery",
  kirana: "Kirana",
  salon: "Salon",
  clinic: "Clinic"
};

/** "founding": one of the Founding 100 in its free Pro months; other free days count under their plan. */
export type PlanKey = "free" | "founding" | "growth" | "pro";
export const PLAN_LABEL: Record<PlanKey, string> = { free: "Free", founding: "Pro, free months", growth: "Growth", pro: "Pro" };

export interface Billing {
  plan: PlanKey;
  label: string;
  /** When the current paid or free period ends, or a dash. */
  next: string;
  state: { text: string; tone: string };
}

const shortDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/** A shop's plan as billing keeps it on the shop's own row (server/billing syncShop). */
export function billingOf(shop: Shop): Billing {
  const trial = shop.planStatus === "trialing";
  const plan: PlanKey = shop.plan === "PRO" ? (trial && shop.founding ? "founding" : "pro") : shop.plan === "GROWTH" ? "growth" : "free";
  const label = trial && plan !== "founding" && plan !== "free" ? `${PLAN_LABEL[plan]}, free days` : PLAN_LABEL[plan];
  const next = plan !== "free" && shop.planEnds ? shortDate.format(shop.planEnds) : "—";
  const state =
    shop.status !== "APPROVED"
      ? { text: shop.status === "REJECTED" ? "Sent back" : "Waiting approval", tone: "wait" }
      : shop.suspended
        ? { text: "Shop suspended", tone: "bad" }
        : shop.planStatus === "past_due"
          ? { text: "Payment late, in grace", tone: "bad" }
          : trial
            ? { text: "Free period", tone: "new" }
            : { text: "Active", tone: "ok" };
  return { plan, label, next, state };
}

export const FOUNDING_LIMIT: number = FOUNDING.seats;

// ---------- Tickets ----------
export type TicketStatus = "OPEN" | "WAITING" | "RESOLVED";
export interface TicketMeta {
  ref: string;
  channel: string;
  kind: string;
  /** Hours we have to reply (complaints: to acknowledge). */
  dueHours: number;
  language: string;
}

export type MsgKind = "them" | "us" | "assistant" | "note";
export interface Msg {
  id: string;
  kind: MsgKind;
  who: string;
  text: string;
  at: number;
}
