import { isService, istDay, type Shop, type ShopKind } from "../sync/model";
import { inr } from "../sync/format";
import { awayRegulars, DAY_MS, liveOrders, MIN_DAYS, priceTip, trackedItem, type Day, type Scope } from "./engine";
import { plural, WEEKDAYS } from "./words";
import { shownOffer } from "../sync/offers";

/**
 * Mitra's grow plan: the few things that would bring this shop more business now, worked out every
 * time it opens from the shop's own rows (menu, payments, customers, orders, earlier days). Nothing
 * comes from other shops or an outside service, so it costs nothing, works offline and leaks nothing.
 *
 * A shop moves through three stages, and the plan follows it:
 * - setup: what stops the first order (the team's review, a menu, UPI, the shop's pin);
 * - first: a ready shop with fewer than FIRST_ORDERS orders, whose job is getting found;
 * - growing: yesterday against a usual day, then the strongest signals in its records (money waiting
 *   on UPI, regulars gone quiet, selling out, a price test, second visits, a dish nobody orders).
 * At most three steps, strongest first, each with the screen that does it.
 */

/** A menu shorter than this gives customers little to choose from. */
export const MENU_MIN = 5;
/** Orders before a shop counts as trading, and the plan turns to its numbers. */
export const FIRST_ORDERS = 10;
/** A step is a screen in the business's app: the website and the phone map each to their own route. */
export type GrowTo = "profile" | "menu" | "bank" | "qr" | "regulars" | "offerNew" | "tip" | "paymentsCheck";

export interface GrowStep {
  id: "review" | "menu" | "upi" | "pin" | "photos" | "share" | "qr" | "unpaid" | "regulars" | "soldout" | "price" | "repeat" | "slow";
  title: string;
  why: string;
  to: GrowTo;
}

export interface Yesterday {
  day: string;
  orders: number;
  sales: number;
  /** Orders on a usual day of that weekday (its last 4), or null with none to compare. */
  usual: number | null;
  words: string;
}

export interface GrowPlan {
  stage: "setup" | "first" | "growing";
  headline: string;
  yesterday: Yesterday | null;
  steps: GrowStep[];
}

const MAX_STEPS = 3;

/** What the shop sells, for step titles: items, products or services. */
function things(kind: ShopKind, n = 2) {
  const one = isService(kind) ? "service" : kind === "kirana" ? "product" : "item";
  return n === 1 ? one : `${one}s`;
}

/** What one sale is called: orders, bookings or visits. */
function sales(kind: ShopKind, n: number) {
  return plural(n, kind === "salon" ? "booking" : kind === "clinic" ? "visit" : "order");
}

/** Who comes and what they do: patients book a clinic, customers book a salon or order from a shop. */
const who = (kind: ShopKind) => (kind === "clinic" ? "Patients" : "Customers");
const act = (kind: ShopKind) => (isService(kind) ? "book" : "order");
/** A clinic can start with one consultation; a menu needs a few choices. */
const menuMin = (kind: ShopKind) => (kind === "clinic" ? 1 : MENU_MIN);

/** What stops a shop from taking its first order, in the order it should be done. */
function setupSteps(shop: Shop, menu: number): GrowStep[] {
  const steps: GrowStep[] = [];
  const { kind } = shop;
  if (shop.status === "REJECTED") {
    steps.push({ id: "review", title: "Fix what the team asked for", why: shop.reviewNote?.trim().replace(/\.$/, "") || `Your shop needs a few changes before ${who(kind).toLowerCase()} can ${act(kind)}`, to: "profile" });
  }
  const min = menuMin(kind);
  if (menu < min) {
    steps.push({
      id: "menu",
      title: menu === 0 ? (min === 1 ? `Add your first ${things(kind, 1)}` : `Add your first ${min} ${things(kind)}`) : `Add ${min - menu} more ${things(kind, min - menu)}`,
      why: menu === 0 ? `${who(kind)} can't ${act(kind)} until there is something to choose` : `${who(kind)} ${act(kind)} more when they have at least ${min} to choose from`,
      to: "menu"
    });
  }
  if (!shop.upi?.trim() && !shop.autoConfirm) steps.push({ id: "upi", title: "Add your UPI ID", why: `${who(kind)} then pay you straight from their ${isService(kind) ? "booking" : "order"}, into your own account`, to: "bank" });
  if (!shop.geo) steps.push({ id: "pin", title: "Set your shop's pin on the map", why: `${who(kind)} nearby find you only once your shop has a pin`, to: "profile" });
  return steps;
}

/** Most of the menu has no photo (not asked of salons and clinics, whose services aren't pictured). */
function photoStep(shop: Shop, items: { photo?: string | null }[]): GrowStep | null {
  if (isService(shop.kind) || items.length < 3) return null;
  const missing = items.filter((i) => !i.photo).length;
  if (missing * 2 <= items.length) return null;
  return { id: "photos", title: `Add photos to ${missing} ${things(shop.kind, missing)}`, why: "Customers choose faster when they can see what they get", to: "menu" };
}

/** Yesterday against a usual day of that weekday: the last 4 such days before it. */
export function yesterdayRead(days: Day[], now: number, kind: ShopKind): Yesterday | null {
  if (!days.length) return null;
  const day = istDay(now - DAY_MS);
  const found = days.find((d) => d.day === day);
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const peers = days.filter((d) => d.day < day && d.weekday === weekday).slice(-4);
  const usual = peers.length ? peers.reduce((s, d) => s + d.orders, 0) / peers.length : null;
  const orders = found?.orders ?? 0;
  const amount = found?.sales ?? 0;
  let words = orders ? `${sales(kind, orders)} and ${inr(amount)} yesterday` : `No ${sales(kind, 2).replace(/^\d+ /, "")} yesterday`;
  if (usual !== null) {
    const diff = orders - Math.round(usual);
    const name = WEEKDAYS[weekday];
    words += Math.abs(diff) <= Math.max(1, Math.round(usual * 0.1)) ? `, about a usual ${name}` : diff > 0 ? `, ${diff} more than a usual ${name}` : `, ${-diff} fewer than a usual ${name}`;
  }
  return { day, orders, sales: amount, usual: usual === null ? null : Math.round(usual), words };
}

/** The signals in a trading shop's records, strongest first. */
function tradingSteps(scope: Scope, days: Day[], shop: Shop): GrowStep[] {
  const { world, shopId, now } = scope;
  const steps: GrowStep[] = [];

  // Money already earned, waiting to be matched in the UPI app.
  const unpaid = Object.values(world.orders).filter((o) => o.shopId === shopId && o.method === "UPI" && o.pay === "PENDING" && o.status !== "CANCELLED" && now - o.createdAt > 30 * 60_000 && now - o.createdAt < 7 * DAY_MS);
  if (unpaid.length) {
    const total = unpaid.reduce((s, o) => s + o.total, 0);
    steps.push({ id: "unpaid", title: `Check ${plural(unpaid.length, "UPI payment")}`, why: `${inr(total)} is waiting to be matched with your UPI app`, to: "paymentsCheck" });
  }

  // Doctors may not solicit patients with offers or price moves (NMC conduct rules): a clinic's plan
  // stops at money waiting and its setup.
  if (shop.kind === "clinic") return steps;

  // Regulars who agreed to offers and haven't come for a week: the cheapest sale there is.
  const away = awayRegulars(scope).agreed;
  if (away.length) {
    steps.push({ id: "regulars", title: `Bring back ${plural(away.length, "regular")}`, why: "They used to come, agreed to offers and haven't ordered in a week", to: "regulars" });
  }

  // Selling out: customers turned away.
  const week = days.slice(-7);
  const out = week.filter((d) => d.soldOutAt);
  if (out.length >= 2) {
    const last = out[out.length - 1];
    // A day's sold-out time is for the item whose stock the shop counts (as in the prep plan).
    const tracked = trackedItem(world, shopId);
    steps.push({ id: "soldout", title: tracked ? `Make more ${tracked.name}` : "Make more of what sells out", why: `You sold out on ${out.length} of the last ${week.length} days, last at ${last.soldOutAt}`, to: "menu" });
  }

  const tip = priceTip(scope, days);
  if (tip) steps.push({ id: "price", title: `Try ${tip.name} at ${inr(tip.to)}`, why: `It is in ${Math.round(tip.part * 100)}% of orders, and a small rise may add ${inr(tip.gainLow)} to ${inr(tip.gainHigh)} a week`, to: "tip" });

  // Few customers come back, and there's no offer to bring them.
  const customers = Object.values(world.customers).filter((c) => c.shopId === shopId);
  if (customers.length >= 15 && !shownOffer(world.offers, shopId, istDay(now))) {
    const back = customers.filter((c) => c.orders >= 2).length;
    if (back * 4 < customers.length) {
      steps.push({ id: "repeat", title: "Start an offer for a second visit", why: `Only ${back} of your ${customers.length} customers have come back`, to: "offerNew" });
    }
  }

  // A dish nobody ordered for two weeks, in a shop with enough orders to tell.
  const recent = liveOrders({ ...scope, since: now - 14 * DAY_MS });
  if (recent.length >= 30) {
    const ordered = new Set(recent.flatMap((o) => o.lines.map((l) => l.itemId)));
    const slow = Object.values(world.items)
      .filter((i) => i.shopId === shopId && i.available && !ordered.has(i.id))
      .sort((a, b) => a.name.localeCompare(b.name))[0];
    if (slow) steps.push({ id: "slow", title: `${slow.name} hasn't sold in 2 weeks`, why: "Put it in an offer, or take it off to keep your menu short", to: "menu" });
  }
  return steps;
}

/** The shop's grow plan for now; null when the shop isn't in the rows. */
export function growPlan(scope: Scope, days: Day[]): GrowPlan | null {
  const { world, shopId, now } = scope;
  const shop = world.shops[shopId];
  if (!shop) return null;
  const items = Object.values(world.items).filter((i) => i.shopId === shopId && i.price > 0);
  const menu = items.filter((i) => i.available).length;
  const setup = setupSteps(shop, menu);
  const photos = photoStep(shop, items);
  const today = liveOrders(scope).filter((o) => istDay(o.createdAt) === istDay(now));
  const total = days.reduce((s, d) => s + d.orders, 0) + today.length;
  const yesterday = yesterdayRead(days, now, shop.kind);

  if (shop.status !== "APPROVED" || (total < FIRST_ORDERS && setup.length)) {
    const headline =
      shop.status === "PENDING"
        ? "The VyapaarMate team is checking your shop, get these ready meanwhile"
        : shop.status === "REJECTED"
          ? `Your shop needs a few changes before ${who(shop.kind).toLowerCase()} can ${act(shop.kind)}`
          : `Get ${shop.name} ready for its first order`;
    return { stage: "setup", headline, yesterday: null, steps: [...setup, ...(photos ? [photos] : [])].slice(0, MAX_STEPS) };
  }

  if (total < FIRST_ORDERS) {
    const share: GrowStep = { id: "share", title: "Share your shop on WhatsApp", why: "Post your shop's link on your status, where your regulars already look", to: "qr" };
    const qr: GrowStep = { id: "qr", title: "Put your QR at the counter", why: `Walk-in ${who(shop.kind).toLowerCase()} scan it and ${act(shop.kind)} from home next time`, to: "qr" };
    const headline = total
      ? `${sales(shop.kind, total)} so far, Mitra starts forecasts after ${MIN_DAYS} days of orders`
      : `No ${sales(shop.kind, 2).replace(/^\d+ /, "")} yet, these bring the first ones`;
    return { stage: "first", headline, yesterday, steps: [...(photos ? [photos] : []), share, qr].slice(0, MAX_STEPS) };
  }

  const steps = [...setup, ...tradingSteps(scope, days, shop), ...(photos ? [photos] : [])];
  if (!steps.length) steps.push({ id: "share", title: "Share your shop on WhatsApp", why: `Every new ${shop.kind === "clinic" ? "patient" : "customer"} who saves your link can ${act(shop.kind)} again from home`, to: "qr" });
  return { stage: "growing", headline: yesterday?.words ?? `${sales(shop.kind, total)} so far`, yesterday, steps: steps.slice(0, MAX_STEPS) };
}

/** The plan as Mitra says it in the Ask chat: where the shop stands, then each step and why. */
export function growAnswer(plan: GrowPlan): string {
  const lines = plan.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.why.charAt(0).toLowerCase()}${s.why.slice(1)}.`);
  return [`${plan.headline}.`, ...lines].join("\n");
}
