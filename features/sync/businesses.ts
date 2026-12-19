import { LIMITS, PLAN_NAMES, PLAN_RANK, type PlanId } from "../billing/plans";
import { cardPhotos } from "../shop-card";
import type { ShopStatus } from "./model";

/**
 * The businesses a signed-in person works on (GET /api/v2/account/businesses). An owner may run more
 * than one: each new one is checked by the VyapaarMate team on its own before it takes orders, and
 * each device works on one at a time (POST the id to switch). Shared by the website and the apps.
 */
export interface MyBusiness {
  id: string;
  name: string;
  local: string;
  script: string;
  kind: string;
  area: string;
  city: string;
  status: ShopStatus;
  reviewNote: string;
  role: "owner" | "staff";
  current: boolean;
  /** The business's own plan: each business has one, and the best among an owner's sets how many they may run. */
  plan: PlanId;
  /** The shop's mobile: another business starts from it when the owner's account has none (codes by email). */
  phone?: string;
  /** The logo and the photos its card shows (Home's card: front photo first, never the logo). */
  logo?: string;
  photos?: string[];
}

/**
 * How many businesses an owner may run: Free covers 1, Growth up to 3 and Pro up to 10, going by the
 * best plan among their businesses (a Founding 100 business counts as Pro). Businesses waiting for
 * approval or sent back count too. When a plan ends, every business stays, and no more can be added.
 * `note` says why another can't be added, or is null when it can. The server checks the same.
 */
export function businessLimit(plans: readonly PlanId[]): { used: number; allowed: number; plan: PlanId; note: string | null } {
  const plan = plans.reduce<PlanId>((best, p) => (PLAN_RANK[p] > PLAN_RANK[best] ? p : best), "free");
  const allowed = LIMITS[plan].businesses;
  const used = plans.length;
  if (used < allowed) return { used, allowed, plan, note: null };
  const note =
    plan === "free"
      ? `Free covers ${LIMITS.free.businesses} business, so move ${used > 1 ? "one" : "it"} to Growth for up to ${LIMITS.growth.businesses} or Pro for up to ${LIMITS.pro.businesses} in Plan and billing`
      : plan === "growth"
        ? `Growth covers up to ${LIMITS.growth.businesses} businesses, so move one to Pro in Plan and billing for up to ${LIMITS.pro.businesses}`
        : `Pro covers up to ${LIMITS.pro.businesses} businesses, so write to support if you need more`;
  return { used, allowed, plan, note };
}

/** "2 of 3 businesses on Growth", for an owner's list. */
export function limitLine(limit: { used: number; allowed: number; plan: PlanId }) {
  return `${limit.used} of ${limit.allowed} ${limit.allowed === 1 ? "business" : "businesses"} on ${PLAN_NAMES[limit.plan]}`;
}

/** What a business's review means for its owner, in a few words, for the business lists. */
export function reviewWords(status: ShopStatus): { text: string; tone: "ok" | "wait" | "bad" } {
  if (status === "APPROVED") return { text: "Taking orders", tone: "ok" };
  if (status === "REJECTED") return { text: "Needs changes", tone: "bad" };
  if (status === "CLOSED") return { text: "Closed", tone: "bad" };
  return { text: "Waiting for approval", tone: "wait" };
}

/** Where a place is, for a list row: area and city, without repeating one. */
export function placeLine(b: Pick<MyBusiness, "area" | "city">) {
  return [b.area, b.city].filter((part, i, all) => part && all.indexOf(part) === i).join(", ");
}

/** The list for the demo, from the shops this device knows: the demo shop and any it registered. */
export function demoBusinesses(shops: Record<string, { id: string; name: string; local: string; script: string; kind: string; area: string; city: string; status: ShopStatus; reviewNote: string; plan?: string; phone?: string; logo?: string | null; cover?: string | null; photos?: string[] }>, ids: string[], current: string | null): MyBusiness[] {
  return [...new Set(ids)]
    .map((id) => shops[id])
    .filter(Boolean)
    .map((s) => ({ id: s.id, name: s.name, local: s.local, script: s.script, kind: s.kind, area: s.area, city: s.city, status: s.status, reviewNote: s.reviewNote, role: "owner", current: s.id === current, plan: planOf(s.plan), phone: s.phone, logo: s.logo ?? "", photos: cardPhotos(s) }));
}

/** A shop row's plan ("PRO") as a plan id, Free when unknown. */
export function planOf(plan: unknown): PlanId {
  const id = String(plan ?? "").toLowerCase();
  return id === "growth" || id === "pro" ? id : "free";
}
