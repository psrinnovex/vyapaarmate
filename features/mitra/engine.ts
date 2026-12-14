import { istDay, istHour, type Customer, type Item, type Offer, type Order, type ShopKind, type World } from "../sync/model";
import { hoursOn, serviceMinutes, staffFor, toMin, type Person, type Salon } from "./salon";
import { saleOf } from "./days";
import { offerAmount, offerDay, shownOffer } from "../sync/offers";
import { inr } from "../sync/format";
import { addDays, daysBetween, hourSpan, listWords, lower, plural, roundRupees, share, shortDate, weekdayOf, WEEKDAYS } from "./words";

/**
 * Mitra's numbers, worked out on the phone from the shop's own rows: earlier days (world.history,
 * plus earlier orders the history doesn't cover), today's orders, items and customers. Nothing
 * comes from other shops or an outside service. Forecasts are ranges meant to hold about 8 days
 * in 10; every screen says they are forecasts. Pure functions, tested in engine.test.ts.
 */

export const DAY_MS = 86_400_000;
/** Earlier days a forecast needs before Mitra gives one. */
export const MIN_DAYS = 3;
/** Orders the item mix needs before Mitra suggests amounts. */
export const MIN_MIX = 8;
/** Regulars to bring back: agreed to offers and not seen for a week (the website's B38 rule). */
export const AWAY_MS = 7 * DAY_MS;

export interface Day {
  day: string;
  weekday: number;
  orders: number;
  sales: number;
  hours: number[];
  soldOutAt: string | null;
  topItem: string;
}

export interface Scope {
  world: World;
  shopId: string;
  now: number;
  /** Ignore everything before this instant ("Delete what Mitra learned"). */
  since?: number;
}

export interface Range {
  low: number;
  high: number;
  mid: number;
}

export interface Forecast extends Range {
  day: string;
  weekday: number;
  /** Which earlier days it leans on. */
  basis: "weekday" | "weekend" | "weekdays" | "all";
  used: number;
  /** Money for the range, in paise, from the shop's average bill. */
  sales: { low: number; high: number };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const isWeekend = (weekday: number) => weekday === 0 || weekday === 6;
const live = (o: Order) => o.status !== "CANCELLED";

function quantile(xs: number[], q: number) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

const blankHours = () => Array.from({ length: 24 }, () => 0);

/** Non-cancelled orders of the shop from `since` up to `now`. */
export function liveOrders({ world, shopId, now, since = 0 }: Scope) {
  return Object.values(world.orders).filter((o) => o.shopId === shopId && live(o) && o.createdAt >= since && o.createdAt <= now);
}

/** Earlier days (before today), oldest first: the day totals, and days built from orders where no total exists. */
export function pastDays({ world, shopId, now, since = 0 }: Scope): Day[] {
  const today = istDay(now);
  const from = since ? istDay(since) : "";
  const days = new Map<string, Day>();
  for (const s of world.history) {
    if (s.shopId !== shopId || s.day >= today || s.day < from) continue;
    const hours = blankHours().map((_, h) => s.hours[h] ?? 0);
    days.set(s.day, { day: s.day, weekday: weekdayOf(s.day), orders: s.orders, sales: s.sales, hours, soldOutAt: s.soldOutAt, topItem: s.topItem });
  }
  const built = new Map<string, Day>();
  for (const o of Object.values(world.orders)) {
    if (o.shopId !== shopId || !live(o) || o.createdAt < since) continue;
    const day = istDay(o.createdAt);
    if (day >= today || days.has(day)) continue;
    let d = built.get(day);
    if (!d) built.set(day, (d = { day, weekday: weekdayOf(day), orders: 0, sales: 0, hours: blankHours(), soldOutAt: null, topItem: "" }));
    d.orders += 1;
    d.sales += saleOf(o);
    d.hours[istHour(o.createdAt)] += 1;
  }
  return [...days.values(), ...built.values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** The days a forecast for `weekday` leans on: that weekday (2 or more), else weekends or weekdays, else all. */
function peers(days: Day[], weekday: number): { list: Day[]; basis: Forecast["basis"] } {
  const same = days.filter((d) => d.weekday === weekday);
  if (same.length >= 2) return { list: same.slice(-4), basis: "weekday" };
  const group = days.filter((d) => isWeekend(d.weekday) === isWeekend(weekday));
  if (group.length >= 2) return { list: group.slice(-8), basis: isWeekend(weekday) ? "weekend" : "weekdays" };
  return { list: days, basis: "all" };
}

/** Rounds a range the way people say it: steps of 5 from 40 up. */
export function niceRange(lowRaw: number, highRaw: number, mid: number): Range {
  const step = highRaw >= 40 ? 5 : 1;
  const low = Math.max(0, Math.floor(lowRaw / step) * step);
  let high = Math.ceil(highRaw / step) * step;
  if (high <= low) high = low + step;
  return { low, high, mid: Math.round(mid) };
}

/** Orders forecast for `day` from the earlier days (the last four weeks before it). Null until MIN_DAYS. */
export function forecastDay(days: Day[], day: string): Forecast | null {
  const known = days.filter((d) => d.day < day && daysBetween(d.day, day) <= 28);
  if (known.length < MIN_DAYS) return null;
  const weekday = weekdayOf(day);
  const p = peers(known, weekday);
  const base = mean(p.list.map((d) => d.orders));
  // How far each earlier day landed from its own peers: the range covers about 8 days in 10.
  const misses = known.map((d) => {
    const m = mean(peers(known.filter((x) => x.day !== d.day), d.weekday).list.map((x) => x.orders));
    return m > 0 ? Math.abs(d.orders - m) / m : 0;
  });
  const spread = clamp(quantile(misses, 0.8), 0.08, 0.35);
  const r = niceRange(base * (1 - spread), base * (1 + spread), base);
  const orders = sum(known.map((d) => d.orders));
  const ticket = orders ? sum(known.map((d) => d.sales)) / orders : 0;
  const step = ticket * r.high >= 500_000 ? 500 : 100;
  return { ...r, day, weekday, basis: p.basis, used: p.list.length, sales: { low: roundRupees(r.low * ticket, step, "down"), high: roundRupees(r.high * ticket, step, "up") } };
}

/** "Saturdays run about 18% above your weekdays." From the last four weeks; null without both kinds of day. */
export function dayCompare(days: Day[], day: string): string | null {
  const known = days.filter((d) => d.day < day && daysBetween(d.day, day) <= 28);
  const weekday = weekdayOf(day);
  const same = known.filter((d) => d.weekday === weekday);
  const others = known.filter((d) => d.weekday !== weekday && !isWeekend(d.weekday));
  if (!same.length || !others.length || !mean(others.map((d) => d.orders))) return null;
  const pct = Math.round((mean(same.map((d) => d.orders)) / mean(others.map((d) => d.orders)) - 1) * 100);
  const them = isWeekend(weekday) ? "your weekdays" : "your other weekdays";
  const who = same.length === 1 ? `Last ${WEEKDAYS[weekday]} ran` : `${WEEKDAYS[weekday]}s run`;
  if (Math.abs(pct) < 3) return `${who} close to ${them}.`;
  return `${who} about ${Math.abs(pct)}% ${pct > 0 ? "above" : "below"} ${them}.`;
}

export interface Check extends Range {
  day: string;
  weekday: number;
  actual: number;
  inside: boolean;
  /** A simple guess to compare with: the same day last week, else the day before. */
  naive: number | null;
  naiveKind: "week" | "day" | null;
}

/** Each of the last `last` days, forecast from the days before it, against what really happened. */
export function backtest(days: Day[], last = 14): Check[] {
  const out: Check[] = [];
  for (const d of days.slice(-last)) {
    const f = forecastDay(days, d.day);
    if (!f) continue;
    const lastWeek = days.find((x) => x.day === addDays(d.day, -7));
    const before = days.filter((x) => x.day < d.day);
    const prev = before[before.length - 1];
    out.push({
      day: d.day,
      weekday: d.weekday,
      low: f.low,
      high: f.high,
      mid: f.mid,
      actual: d.orders,
      inside: d.orders >= f.low && d.orders <= f.high,
      naive: lastWeek ? lastWeek.orders : prev ? prev.orders : null,
      naiveKind: lastWeek ? "week" : prev ? "day" : null,
    });
  }
  return out;
}

/** How the checks went: days inside the range, the usual miss, and the simple guess's miss. */
export function accuracy(checks: Check[]) {
  const inside = checks.filter((c) => c.inside).length;
  const miss = Math.round(mean(checks.map((c) => Math.abs(c.actual - c.mid))));
  const guessed = checks.filter((c) => c.naive !== null);
  const naiveMiss = guessed.length ? Math.round(mean(guessed.map((c) => Math.abs(c.actual - (c.naive ?? 0))))) : null;
  const naiveKind = guessed.length && guessed.every((c) => c.naiveKind === "week") ? "week" : guessed.length ? "day" : null;
  return { n: checks.length, inside, miss, naiveMiss, naiveKind };
}

// ---------- hours ----------

/** Average orders in each hour of the day, on that weekday when there are such days, else all. */
export function hourly(days: Day[], weekday?: number) {
  const same = weekday === undefined ? [] : days.filter((d) => d.weekday === weekday);
  const list = same.length ? same : days;
  return blankHours().map((_, h) => mean(list.map((d) => d.hours[h] ?? 0)));
}

/** Start of the `width` hours with the most orders. */
export function busiestStart(hours: number[], width: number, skip: (h: number) => boolean = () => false) {
  let best = -1;
  let start = -1;
  for (let s = 0; s + width <= 24; s++) {
    if (Array.from({ length: width }, (_, k) => s + k).some(skip)) continue;
    const total = sum(hours.slice(s, s + width));
    if (total > best) {
      best = total;
      start = s;
    }
  }
  return { start, total: best };
}

export interface Rush {
  start: number;
  end: number;
  perHour: number;
  /** A smaller second peak (evenings), if there is one. */
  second: { start: number; end: number } | null;
}

/** The busiest two hours, and a second peak at least 40% as busy away from it. Null without orders. */
export function rush(hours: number[]): Rush | null {
  const main = busiestStart(hours, 2);
  if (main.start < 0 || main.total <= 0) return null;
  const near = (h: number) => h >= main.start - 2 && h <= main.start + 3;
  const other = busiestStart(hours, 2, near);
  const second = other.start >= 0 && other.total >= main.total * 0.4 ? { start: other.start, end: other.start + 2 } : null;
  return { start: main.start, end: main.start + 2, perHour: main.total / 2, second };
}

/** Staff words for the rush: "2 on the counter 8 to 10 am" when it runs past 12 an hour (and staff tips are on). */
export function rushWords(r: Rush, staff = true) {
  return `${staff && r.perHour >= 12 ? "2 on the counter" : "Most orders"} ${hourSpan(r.start, r.end)}`;
}

/** The six hours around the busiest part of the day, for the bar chart. */
export function chartHours(hours: number[], width = 6) {
  const { start } = busiestStart(hours, width);
  return Array.from({ length: width }, (_, k) => Math.max(0, start) + k);
}

/** The first of `hours` (in order) with a quarter of the peak or more: when things must be ready. */
export function readyBy(avg: number[], hours: number[]) {
  const top = Math.max(0, ...avg);
  return hours.find((h) => avg[h] >= top * 0.25) ?? hours[0];
}

// ---------- items ----------

export interface Mix {
  itemId: string;
  name: string;
  qty: number;
  inOrders: number;
  revenue: number;
}

/** What sells, from the orders Mitra can see: quantity, orders that have it, and money. Most sold first. */
export function itemMix(scope: Scope) {
  const orders = liveOrders(scope);
  const mix = new Map<string, Mix>();
  for (const o of orders) {
    const seen = new Set<string>();
    for (const l of o.lines) {
      const m = mix.get(l.itemId) ?? { itemId: l.itemId, name: scope.world.items[l.itemId]?.name ?? l.name, qty: 0, inOrders: 0, revenue: 0 };
      m.qty += l.qty;
      m.revenue += l.qty * l.price;
      if (!seen.has(l.itemId)) m.inOrders += 1;
      seen.add(l.itemId);
      mix.set(l.itemId, m);
    }
  }
  return { orders: orders.length, items: [...mix.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue) };
}

const DRINK = /coffee|tea|chai|juice|lassi|milk|shake|soda|water|buttermilk|majjiga/i;

export function unitFor(name: string, kind: ShopKind | undefined) {
  if (DRINK.test(name)) return "cups";
  if (kind === "bakery") return "pieces";
  if (kind === "kirana") return "packs";
  return "portions";
}

/** The item whose stock is counted and sells most: the one sell-outs are about (the website's B38 rule). */
export function trackedItem(world: World, shopId: string): Item | null {
  return Object.values(world.items).filter((i) => i.shopId === shopId && i.stock !== null).sort((a, b) => b.sold - a.sold)[0] ?? null;
}

/** "Once, 11:10 am", "3 times, last 10:50 am", or "No". */
export function soldOutWords(days: Day[]) {
  const out = days.filter((d) => d.soldOutAt);
  if (!out.length) return "No";
  const last = out[out.length - 1].soldOutAt;
  return out.length === 1 ? `Once, ${last}` : `${out.length} times, last ${last}`;
}

export interface PlanRow {
  itemId: string;
  name: string;
  item: Item | null;
  low: number;
  high: number;
  unit: string;
  reason: string;
  /** Stock to set: the top of the range, rounded up to 5. */
  suggested: number;
  soldOut: string;
}

/** What to make for a forecast day: each top item's share of orders times the forecast range. */
export function prepPlan(scope: Scope, days: Day[], forecast: Forecast | null, limit = 4): PlanRow[] {
  const mix = itemMix(scope);
  if (!forecast || mix.orders < MIN_MIX) return [];
  const kind = scope.world.shops[scope.shopId]?.kind;
  const tracked = trackedItem(scope.world, scope.shopId);
  const recent = days.filter((d) => daysBetween(d.day, forecast.day) <= 28);
  const soldOut = recent.filter((d) => d.soldOutAt);
  const sameDay = recent.filter((d) => d.weekday === forecast.weekday);
  const rows: PlanRow[] = [];
  for (const m of mix.items) {
    if (rows.length >= limit) break;
    const per = m.qty / mix.orders;
    const r = niceRange(per * forecast.low, per * forecast.high, per * forecast.mid);
    if (r.high < 1) continue;
    const isTracked = tracked?.id === m.itemId;
    const part = m.inOrders / mix.orders;
    const reason =
      isTracked && soldOut.length
        ? `Sold out by ${soldOut[soldOut.length - 1].soldOutAt} on ${soldOut.length} of the last ${recent.length} days`
        : part >= 0.095
          ? `${share(part)} orders have it`
          : `In ${m.inOrders} of your last ${mix.orders} orders`;
    rows.push({
      itemId: m.itemId,
      name: m.name,
      item: scope.world.items[m.itemId] ?? null,
      low: r.low,
      high: r.high,
      unit: unitFor(m.name, kind),
      reason,
      suggested: Math.ceil(r.high / 5) * 5,
      soldOut: isTracked ? soldOutWords(sameDay.length ? sameDay : recent) : "No",
    });
  }
  return rows;
}

// ---------- regulars ----------

export interface Regular {
  customer: Customer;
  first: string;
  usual: string | null;
  sub: string;
  chance: "may" | "low";
}

const partOfDay = (at: number) => {
  const h = istHour(at);
  return h < 12 ? "mornings" : h < 17 ? "afternoons" : "evenings";
};

/** What a customer usually has ("idli and coffee") and when ("mornings"), from their orders Mitra can see. */
export function usualOf(world: World, customer: Customer) {
  const mine = Object.values(world.orders).filter((o) => o.shopId === customer.shopId && o.customerId === customer.id && live(o));
  const qty = new Map<string, number>();
  for (const o of mine) for (const l of o.lines) qty.set(l.name, (qty.get(l.name) ?? 0) + l.qty);
  const top = [...qty.entries()].sort((a, b) => b[1] - a[1]);
  const usual = top.length ? listWords((top[1] && top[1][1] * 2 >= top[0][1] ? top.slice(0, 2) : top.slice(0, 1)).map(([name]) => lower(name))) : null;
  const parts = new Map<string, number>();
  for (const o of mine) parts.set(partOfDay(o.createdAt), (parts.get(partOfDay(o.createdAt)) ?? 0) + 1);
  const bestPart = [...parts.entries()].sort((a, b) => b[1] - a[1])[0];
  const when = mine.length >= 2 && bestPart && bestPart[1] / mine.length >= 0.6 ? bestPart[0] : null;
  return { usual, when };
}

/**
 * Customers not seen for a week: those who agreed to offers (to message), how many didn't, and how
 * many already got a reminder this week (they aren't suggested again until a week has passed).
 */
export function awayRegulars({ world, shopId, now }: Scope) {
  const away = Object.values(world.customers).filter((c) => c.shopId === shopId && now - c.lastAt > AWAY_MS);
  const noted = new Set(Object.values(world.messages).filter((m) => m.shopId === shopId && m.kind === "reminder" && now - m.at < AWAY_MS).map((m) => m.customerId));
  const reminded = away.filter((c) => c.offers && noted.has(c.id)).length;
  const agreed = away
    .filter((c) => c.offers && !noted.has(c.id))
    .sort((a, b) => b.orders - a.orders || a.lastAt - b.lastAt)
    .map((customer): Regular => {
      const { usual, when } = usualOf(world, customer);
      const gap = customer.orders > 1 ? (customer.lastAt - customer.firstAt) / (customer.orders - 1) : Infinity;
      const chance = customer.orders >= 3 && now - customer.lastAt <= 2.5 * gap ? "may" : "low";
      const last = `Last came ${shortDate(istDay(customer.lastAt))}.`;
      const sub = usual ? `${last} Usually ${usual}${when ? `, ${when}` : ""}` : `${last} ${plural(customer.orders, "visit")} so far`;
      return { customer, first: customer.name.split(/\s+/)[0] || customer.name, usual, sub, chance };
    });
  return { agreed, others: away.filter((c) => !c.offers).length, reminded };
}

/** The offer a "come back" message can carry: one customers can use today (switched on, within its days), used most. */
export function bestOffer(world: World, shopId: string, now: number): Offer | null {
  return shownOffer(world.offers, shopId, istDay(now)) ?? null;
}

/** The note a regular gets: their name and usual order, and the shop's offer when it has one. */
export function backMessage(r: Pick<Regular, "first" | "usual"> | undefined, offer: Offer | null) {
  const first = r?.first ?? "there";
  const usual = r?.usual;
  const are = usual && (/ and /.test(usual) || /[^s]s$/.test(usual));
  const ready = usual ? `Your ${usual} ${are ? "are" : "is"} ready when you are` : "We're ready when you are";
  const deal = offer ? `${offerAmount(offer)}${offer.minOrder ? ` orders of ${inr(offer.minOrder)} or more` : ""} with ${offer.code}${offer.ends ? `, until ${offerDay(offer.ends)}` : ""}` : "";
  return `We haven't seen you in a while, ${first}. ${ready}${deal ? `: ${deal}.` : "."}`;
}

/** WhatsApp costs about 86 paise a message (Meta's marketing rate), before GST. */
export const MESSAGE_PAISE = 86;

// ---------- a price tip ----------

export interface PriceTip {
  id: string;
  itemId: string;
  name: string;
  from: number;
  to: number;
  /** Share of orders that have the item. */
  part: number;
  perDay: number;
  /** More a week if fewer than 1 in 10 skip it (low) or nobody does (high), and the loss if 1 in 4 skip it. Paise. */
  gainLow: number;
  gainHigh: number;
  lossMax: number;
  ticket: number;
}

/** A small price test for a cheap item most orders carry; null when the orders don't support one. */
export function priceTip(scope: Scope, days: Day[]): PriceTip | null {
  const mix = itemMix(scope);
  const recent = days.slice(-7);
  if (mix.orders < 15 || recent.length < MIN_DAYS) return null;
  const ordersPerDay = mean(recent.map((d) => d.orders));
  const totalOrders = sum(recent.map((d) => d.orders));
  const ticket = totalOrders ? sum(recent.map((d) => d.sales)) / totalOrders : 0;
  const pick = mix.items
    .map((m) => ({ m, item: scope.world.items[m.itemId], part: m.inOrders / mix.orders }))
    .filter((x) => x.item && x.item.price > 0 && x.item.price <= 6000 && x.part >= 0.3)
    .sort((a, b) => b.part - a.part)[0];
  if (!pick) return null;
  const p = pick.item.price;
  // About a fifth more, in ₹5 steps: enough that 1 in 10 skipping it still leaves more money.
  const step = Math.max(500, Math.round((p * 0.2) / 500) * 500);
  const perDay = (pick.m.qty / mix.orders) * ordersPerDay;
  const week = perDay * 7;
  const gainHigh = week * step;
  const gainLow = 0.9 * week * (p + step) - week * p;
  const loss = week * p - 0.75 * week * (p + step);
  if (gainLow <= 0) return null;
  return {
    id: `price:${pick.m.itemId}:${p + step}`,
    itemId: pick.m.itemId,
    name: pick.m.name,
    from: p,
    to: p + step,
    part: pick.part,
    perDay,
    gainLow: roundRupees(gainLow, 100, "down"),
    gainHigh: roundRupees(gainHigh, 100, "up"),
    lossMax: loss > 0 ? roundRupees(loss, 100, "up") : 0,
    ticket,
  };
}

// ---------- the week ----------

export interface Week {
  from: string;
  to: string;
  days: Day[];
  sales: number;
  orders: number;
  /** The seven days before, when all of them are known. */
  prev: { sales: number; orders: number } | null;
}

/** The last seven days before today, and the seven before them when Mitra has them all. */
export function lastWeek(days: Day[], now: number): Week {
  const today = istDay(now);
  const from = addDays(today, -7);
  const to = addDays(today, -1);
  const these = days.filter((d) => d.day >= from && d.day <= to);
  const before = days.filter((d) => d.day >= addDays(today, -14) && d.day < from);
  return {
    from,
    to,
    days: these,
    sales: sum(these.map((d) => d.sales)),
    orders: sum(these.map((d) => d.orders)),
    prev: before.length === 7 && these.length === 7 ? { sales: sum(before.map((d) => d.sales)), orders: sum(before.map((d) => d.orders)) } : null,
  };
}

/** Forecasts for `count` days from `start`. */
export function nextDays(days: Day[], start: string, count = 7) {
  return Array.from({ length: count }, (_, k) => {
    const day = addDays(start, k);
    return { day, weekday: weekdayOf(day), forecast: forecastDay(days, day) };
  });
}

/** Busy hours by weekday: rows are the shop's six busiest hours (in order), columns the 7 weekdays from `firstWeekday`. */
export function heatmap(days: Day[], firstWeekday: number) {
  const all = hourly(days);
  const hours = all
    .map((v, h) => ({ v, h }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)
    .slice(0, 6)
    .map((x) => x.h)
    .sort((a, b) => a - b);
  const weekdays = Array.from({ length: 7 }, (_, k) => (firstWeekday + k) % 7);
  const cells = hours.map((h) =>
    weekdays.map((w) => {
      const same = days.filter((d) => d.weekday === w);
      return same.length ? mean(same.map((d) => d.hours[h] ?? 0)) : null;
    })
  );
  let peak: { weekday: number; hour: number; v: number } | null = null;
  cells.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v !== null && v > 0 && (!peak || v > peak.v)) peak = { weekday: weekdays[c], hour: hours[r], v };
    })
  );
  const max = Math.max(0, ...cells.flat().map((v) => v ?? 0));
  return { hours, weekdays, cells, max, peak: peak as { weekday: number; hour: number; v: number } | null };
}

// ---------- clinic ----------

/** Minutes a doctor gives each patient when the clinic hasn't said (the clinic boards' default). */
export const PER_PATIENT = 15;

export interface ClinicHour {
  hour: number;
  patients: number;
  /** Forecast wait for someone arriving in that hour, minutes, rounded to 5. */
  wait: number;
}

/** Patients per hour for a forecast day, and the queue's wait with one doctor at `perPatient` minutes each. */
export function clinicDay(days: Day[], forecast: Forecast | null, perPatient = PER_PATIENT, limit = 8): ClinicHour[] {
  if (!forecast) return [];
  const avg = hourly(days, forecast.weekday);
  const total = sum(avg);
  if (!total) return [];
  const top = Math.max(...avg);
  const hours = avg
    .map((v, h) => ({ v, h }))
    .filter((x) => x.v >= top * 0.1)
    .sort((a, b) => b.v - a.v)
    .slice(0, limit)
    .map((x) => x.h)
    .sort((a, b) => a - b);
  const capacity = 60 / Math.max(1, perPatient);
  let backlog = 0;
  let prev = -2;
  return hours.map((hour) => {
    if (hour !== prev + 1) backlog = 0; // a new session starts with an empty room
    prev = hour;
    const patients = (avg[hour] / total) * forecast.mid;
    const over = Math.max(0, patients - capacity);
    const wait = Math.round(((backlog + over / 2) * perPatient) / 5) * 5;
    backlog = Math.max(0, backlog + patients - capacity);
    return { hour, patients, wait };
  });
}

/** Morning tokens one doctor can see before waits pass 45 minutes; null when the forecast stays under it. */
export function morningCap(hours: ClinicHour[], forecast: Pick<Forecast, "high" | "mid"> | null, perPatient = PER_PATIENT) {
  const morning = hours.filter((h) => h.hour < 14);
  if (!forecast || !morning.length || !forecast.mid) return null;
  const minutes = (morning[morning.length - 1].hour - morning[0].hour + 1) * 60;
  const cap = Math.floor((minutes + 45) / Math.max(1, perPatient));
  const morningShare = sum(morning.map((h) => h.patients)) / forecast.mid;
  return forecast.high * morningShare > cap ? { cap, until: morning[morning.length - 1].hour + 1 } : null;
}

// ---------- salon ----------

export interface SalonDay {
  day: string;
  weekday: number;
  booked: number;
  likely: number;
  /** Shares of the week's busiest day, 0 to 1, for the bars. */
  bookedPart: number;
  likelyPart: number;
}

/** Bookings by day for the next `count` days, with the visits the forecast says are likely to add. */
export function salonWeek(scope: Scope, days: Day[], start: string, count = 7): SalonDay[] {
  const bookings = liveOrders({ ...scope, now: Number.MAX_SAFE_INTEGER }).filter((o) => o.slot !== null);
  const raw = nextDays(days, start, count).map(({ day, weekday, forecast }) => {
    const booked = bookings.filter((o) => istDay(o.slot ?? o.createdAt) === day).length;
    return { day, weekday, booked, likely: forecast ? Math.max(0, forecast.mid - booked) : 0, top: Math.max(booked, forecast?.high ?? 0) };
  });
  const scale = Math.max(1, ...raw.map((d) => d.top));
  return raw.map((d) => ({ day: d.day, weekday: d.weekday, booked: d.booked, likely: d.likely, bookedPart: d.booked / scale, likelyPart: d.likely / scale }));
}

/** The quietest three open hours of a weekday, from earlier days: [start, end). */
export function quietHours(days: Day[], weekday: number) {
  const avg = hourly(days, weekday);
  const all = hourly(days);
  const top = Math.max(0, ...all);
  if (!top) return null;
  const open = all.map((v, h) => ({ v, h })).filter((x) => x.v >= top * 0.1).map((x) => x.h);
  if (open.length < 3) return null;
  const first = open[0];
  const last = open[open.length - 1];
  let best: { start: number; v: number } | null = null;
  for (let s = first; s + 3 <= last + 1; s++) {
    const v = avg[s] + avg[s + 1] + avg[s + 2];
    if (!best || v < best.v) best = { start: s, v };
  }
  return best ? { start: best.start, end: best.start + 3 } : null;
}

/** Bookings a first-time customer made six or more days ahead that are still coming: likely no-shows. */
export function unsureBookings({ world, shopId, now }: Scope) {
  return Object.values(world.orders).filter((o) => {
    if (o.shopId !== shopId || o.slot === null || o.slot <= now || o.status === "CANCELLED" || o.status === "DELIVERED") return false;
    const c = world.customers[o.customerId];
    return o.slot - o.createdAt >= 6 * DAY_MS && (!c || c.orders <= 1);
  });
}

/** Noon in India on `day`, as an instant (for "who works that day"). */
export const noonOf = (day: string) => Date.parse(`${day}T12:00:00+05:30`);

/** Minutes a person works on `day`, breaks taken out; 0 when off. */
export function workMinutes(person: Person, day: string) {
  const h = hoursOn(person, noonOf(day));
  if (!h) return 0;
  const pause = h.h.breakStart && h.h.breakEnd ? Math.max(0, toMin(h.h.breakEnd) - toMin(h.h.breakStart)) : 0;
  return Math.max(0, h.end - h.start - pause);
}

/** On `day`: someone booked for 90% or more of their hours, and who has the most time free. Null when nobody is full. */
export function fullPerson(world: World, shopId: string, salon: Salon, day: string) {
  const booked = new Map<string, number>();
  for (const o of Object.values(world.orders)) {
    if (o.shopId !== shopId || o.status === "CANCELLED" || o.slot === null || istDay(o.slot) !== day) continue;
    const who = staffFor(o, salon);
    booked.set(who, (booked.get(who) ?? 0) + serviceMinutes(world, o));
  }
  const load = salon.people
    .map((person) => ({ person, work: workMinutes(person, day), used: booked.get(person.id) ?? 0 }))
    .filter((x) => x.work > 0);
  const full = load.filter((x) => x.used >= x.work * 0.9).sort((a, b) => b.used / b.work - a.used / a.work)[0];
  if (!full) return null;
  const free = load
    .filter((x) => x.person.id !== full.person.id)
    .map((x) => ({ person: x.person, minutes: x.work - x.used }))
    .sort((a, b) => b.minutes - a.minutes)[0];
  return { person: full.person, free: free && free.minutes >= 60 ? { person: free.person, hours: Math.floor(free.minutes / 60) } : null };
}

// ---------- tests ----------

export interface TestLike {
  itemId: string;
  from: number;
  to: number;
  at: number;
}

export interface TestProgress {
  /** Day of the test, 1 to 14 (more once it has run its course). */
  day: number;
  done: boolean;
  /** The item sold per day with orders, in the two weeks before and since the start. */
  before: number | null;
  after: number | null;
  verdict: "early" | "keep" | "back" | "unclear";
  words: string;
}

/** How a price test is going: the item's daily sales before and after, and a verdict after 14 days. */
export function testProgress(test: TestLike, world: World, shopId: string, now: number): TestProgress {
  const day = Math.max(1, Math.floor((now - test.at) / DAY_MS) + 1);
  const perDay = (from: number, to: number) => {
    const days = new Set<string>();
    let qty = 0;
    for (const o of Object.values(world.orders)) {
      if (o.shopId !== shopId || !live(o) || o.createdAt < from || o.createdAt >= to) continue;
      days.add(istDay(o.createdAt));
      for (const l of o.lines) if (l.itemId === test.itemId) qty += l.qty;
    }
    return days.size ? qty / days.size : null;
  };
  const before = perDay(test.at - 14 * DAY_MS, test.at);
  const after = perDay(test.at, now);
  const name = lower(world.items[test.itemId]?.name ?? "the item");
  const done = day > 14;
  let verdict: TestProgress["verdict"] = "early";
  if (done && before && after !== null) {
    const change = (after * test.to - before * test.from) / (before * test.from);
    verdict = change >= 0.05 ? "keep" : change <= -0.05 ? "back" : "unclear";
  }
  const round1 = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
  const words =
    after === null
      ? "Collecting days"
      : before === null
        ? `${round1(after)} ${name} a day since it started`
        : `${round1(after)} ${name} a day, against ${round1(before)} before`;
  return { day, done, before, after, verdict, words };
}
