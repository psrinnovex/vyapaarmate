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
}

/** What a business's review means for its owner, in a few words, for the business lists. */
export function reviewWords(status: ShopStatus): { text: string; tone: "ok" | "wait" | "bad" } {
  if (status === "APPROVED") return { text: "Taking orders", tone: "ok" };
  if (status === "REJECTED") return { text: "Needs changes", tone: "bad" };
  return { text: "Waiting for approval", tone: "wait" };
}

/** Where a place is, for a list row: area and city, without repeating one. */
export function placeLine(b: Pick<MyBusiness, "area" | "city">) {
  return [b.area, b.city].filter((part, i, all) => part && all.indexOf(part) === i).join(", ");
}

/** The list for the demo, from the shops this device knows: the demo shop and any it registered. */
export function demoBusinesses(shops: Record<string, { id: string; name: string; local: string; script: string; kind: string; area: string; city: string; status: ShopStatus; reviewNote: string }>, ids: string[], current: string | null): MyBusiness[] {
  return [...new Set(ids)]
    .map((id) => shops[id])
    .filter(Boolean)
    .map((s) => ({ id: s.id, name: s.name, local: s.local, script: s.script, kind: s.kind, area: s.area, city: s.city, status: s.status, reviewNote: s.reviewNote, role: "owner", current: s.id === current }));
}
