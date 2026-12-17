import { istDay, isService, timeIST, type DayStat, type Order, type PayMethod, type Shop, type ShopKind } from "../sync/model";
import { count, inr } from "../sync/format";
import { dayFor } from "./days";
import { offerState, offerWords } from "../sync/offers";
import { awayRegulars, forecastDay, hourly, pastDays, prepPlan, priceTip, rush, trackedItem, type Scope } from "./engine";
import { growAnswer, growPlan } from "./grow";
import { understand, type Period, type Topic, type Understood } from "./understand";
import { addDays, daysBetween, hourSpan, hourWord, listWords, lower, oneLine, plural, rangeWords, shortDate, weekdayOf, WEEKDAYS, dayParts } from "./words";

/**
 * Mitra's answers from the shop's own rows, the same on the website and the phone: what the
 * question is about (understand.ts), for which days, then the numbers. Days before today come
 * from the server's day totals (server/sync/history.ts), today from the live orders. Counts and
 * money are exact; forecasts are ranges and say so; suggestions say they are suggestions. Each
 * answer opens with what it answers ("Sales today"), so a misread question shows at once.
 */

export type AnswerKind = "exact" | "forecast" | "suggestion" | "none";

export interface MitraAnswer extends Understood {
  /** What was answered, as a heading: "Sales this week". */
  title: string;
  text: string;
  kind: AnswerKind;
  /** For a question asked in Telugu or Hindi: the main figure in that language, built from the same numbers. */
  local?: string;
}

/** The days a period covers, oldest first, never past today, and how to say it. */
export interface Span {
  from: string;
  to: string;
  /** "today", "this week (Monday 8 Dec to today)" */
  words: string;
  /** "Today", "This week" */
  head: string;
  /** The span includes today, so its numbers are still moving. */
  live: boolean;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function spanOf(period: Exclude<Period, "tomorrow">, now: number): Span {
  const today = istDay(now);
  const d = (from: string, to: string, head: string, words: string): Span => ({ from, to, head, words, live: to === today });
  const range = (from: string, to: string) => (from === to ? shortDate(from) : `${shortDate(from)} to ${to === today ? "today" : shortDate(to)}`);
  switch (period) {
    case "today":
      return d(today, today, "Today", "today");
    case "yesterday": {
      const y = addDays(today, -1);
      return d(y, y, "Yesterday", `yesterday, ${WEEKDAYS[weekdayOf(y)]} ${shortDate(y)}`);
    }
    case "week": {
      const from = addDays(today, -((weekdayOf(today) + 6) % 7));
      return d(from, today, "This week", from === today ? "this week (today is Monday)" : `this week (Monday ${range(from, today)})`);
    }
    case "lastWeek": {
      const to = addDays(today, -((weekdayOf(today) + 6) % 7) - 1);
      const from = addDays(to, -6);
      return d(from, to, "Last week", `last week (Monday ${range(from, to)})`);
    }
    case "last7": {
      const from = addDays(today, -6);
      return d(from, today, "Last 7 days", `in the last 7 days (${range(from, today)})`);
    }
    case "month": {
      const from = `${today.slice(0, 8)}01`;
      return d(from, today, "This month", `this month (${range(from, today)})`);
    }
    case "lastMonth": {
      const to = addDays(`${today.slice(0, 8)}01`, -1);
      const from = `${to.slice(0, 8)}01`;
      return d(from, to, "Last month", `last month (${MONTHS[dayParts(to).month]})`);
    }
  }
}

/** Each day of the span, oldest first. */
const daysOf = (span: Pick<Span, "from" | "to">) => Array.from({ length: daysBetween(span.from, span.to) + 1 }, (_, i) => addDays(span.from, i));

interface Totals {
  days: DayStat[];
  orders: number;
  sales: number;
  cancelled: number;
  cancelledSales: number;
  visits: number;
  discount: number;
  offerOrders: number;
  rated: number;
  stars: number;
  items: Map<string, { qty: number; money: number }>;
  paid: Partial<Record<PayMethod, number>>;
  /** Days with orders that were stored without item details (older sample data). */
  noDetail: number;
}

function totals(scope: Scope, span: Pick<Span, "from" | "to">): Totals {
  const days = daysOf(span).map((day) => dayFor(scope.world, scope.shopId, day, scope.now));
  const t: Totals = { days, orders: 0, sales: 0, cancelled: 0, cancelledSales: 0, visits: 0, discount: 0, offerOrders: 0, rated: 0, stars: 0, items: new Map(), paid: {}, noDetail: 0 };
  for (const d of days) {
    t.orders += d.orders;
    t.sales += d.sales;
    t.cancelled += d.cancelled ?? 0;
    t.cancelledSales += d.cancelledSales ?? 0;
    t.visits += d.customers ?? 0;
    t.discount += d.discount ?? 0;
    t.offerOrders += d.offerOrders ?? 0;
    t.rated += d.rated ?? 0;
    t.stars += d.stars ?? 0;
    if (!d.items && d.orders) t.noDetail += 1;
    for (const [name, qty, money] of d.items ?? []) {
      const it = t.items.get(name) ?? { qty: 0, money: 0 };
      it.qty += qty;
      it.money += money;
      t.items.set(name, it);
    }
    for (const [m, v] of Object.entries(d.paid ?? {}) as [PayMethod, number][]) t.paid[m] = (t.paid[m] ?? 0) + v;
  }
  return t;
}

/** What a business calls an order: orders, patients (clinics), visits (salons). */
export function unitOf(kind: ShopKind | undefined, n = 2) {
  const [one, many] = kind === "clinic" ? ["patient", "patients"] : kind === "salon" ? ["visit", "visits"] : ["order", "orders"];
  return n === 1 ? one : many;
}
const units = (n: number, kind: ShopKind | undefined) => `${count(n)} ${unitOf(kind, n)}`;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const ordersOf = (scope: Scope) => Object.values(scope.world.orders).filter((o) => o.shopId === scope.shopId);
const inSpan = (at: number, span: Pick<Span, "from" | "to">) => {
  const day = istDay(at);
  return day >= span.from && day <= span.to;
};
/**
 * The oldest day whose finished orders this device holds in full. The server sends open orders of
 * any age but finished and cancelled ones from the last 14 days only (server/sync/service.ts).
 */
const heldFrom = (now: number) => istDay(now - 13 * 86_400_000);
/** "on 30 Nov", "from 5 Dec to today": the part of a span the device holds. */
const heldWords = (span: Pick<Span, "to">, held: string, today: string) => (span.to === held ? `on ${shortDate(held)}` : `from ${shortDate(held)} to ${span.to === today ? "today" : shortDate(span.to)}`);
/** Unpaid orders, newest first, within the span if one was asked. */
const unpaidOf = (scope: Scope, span: Pick<Span, "from" | "to"> | null) =>
  ordersOf(scope)
    .filter((o) => o.status !== "CANCELLED" && (o.pay === "PENDING" || o.pay === "FAILED") && (!span || inSpan(o.createdAt, span)))
    .sort((a, b) => b.createdAt - a.createdAt);
const who = (o: Order) => (o.customer && !/^walk-?in$/i.test(o.customer) ? o.customer : "walk-in");
const PAY_WORD: Record<PayMethod, string> = { UPI: "UPI", CASH: "cash", ONLINE: "online through your gateway" };

/** The same days one step back, for a span that has ended: the week before, the month before. */
function before(period: Period, span: Span): Pick<Span, "from" | "to"> | null {
  if (span.live) return null;
  if (period === "yesterday" || period === "lastWeek") return { from: addDays(span.from, -7), to: addDays(span.to, -7) };
  if (period === "lastMonth") {
    const to = addDays(span.from, -1);
    return { from: `${to.slice(0, 8)}01`, to };
  }
  return null;
}

function change(now: number, then: number, words: string) {
  if (!then) return "";
  if (now === then) return `The same as ${words}.`;
  const pct = Math.round((Math.abs(now - then) / then) * 100);
  return `${inr(Math.abs(now - then))} (${pct}%) ${now > then ? "more" : "less"} than ${words}, ${inr(then)}.`;
}

// ---------- the answers ----------

type Ctx = { scope: Scope; shop: Shop | undefined; kind: ShopKind | undefined; u: Understood };
type Out = Omit<MitraAnswer, keyof Understood>;

function sales({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const parts = [`${inr(t.sales)} from ${units(t.orders, kind)}${span.live && span.from === span.to ? " so far" : ""}.`];
  if (t.cancelled) parts.push(`${plural(t.cancelled, "cancelled order")} (${inr(t.cancelledSales)}) not counted.`);
  const open = t.days.filter((d) => d.orders);
  const best = [...open].sort((a, b) => b.sales - a.sales)[0];
  const worst = [...open].sort((a, b) => a.sales - b.sales)[0];
  if (open.length >= 2 && best.sales !== worst.sales) {
    parts.push(`Best day ${WEEKDAYS[weekdayOf(best.day)]} ${shortDate(best.day)} with ${inr(best.sales)}, slowest ${WEEKDAYS[weekdayOf(worst.day)]} ${shortDate(worst.day)} with ${inr(worst.sales)}.`);
  }
  const back = before(period, span);
  if (back) parts.push(change(t.sales, totals(scope, back).sales, period === "lastMonth" ? "the month before" : period === "yesterday" ? `the ${WEEKDAYS[weekdayOf(span.from)]} before` : "the week before"));
  if (t.sales) parts.push("Sales leave out VyapaarMate's handling fee and cancelled orders.");
  return { title: `Sales ${span.head.toLowerCase()}`, text: oneLine([`Sales ${span.words}: ${parts.shift()}`, ...parts]), kind: "exact" };
}

function orders({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const unit = unitOf(kind);
  const parts = [`${cap(unit)} ${span.words}: ${count(t.orders)}${span.live && span.from === span.to ? " so far" : ""}.`];
  const n = daysOf(span).length;
  if (n > 1 && t.orders) parts.push(`About ${count(Math.round(t.orders / n))} a day.`);
  if (t.cancelled) parts.push(`${plural(t.cancelled, "more was", "more were")} cancelled and not counted.`);
  if (span.from >= heldFrom(scope.now)) {
    const app = ordersOf(scope).filter((o) => o.status !== "CANCELLED" && inSpan(o.createdAt, span) && o.source === "app").length;
    if (app && app < t.orders) parts.push(`${count(app)} came through the app and ${count(t.orders - app)} at the counter.`);
  }
  return { title: `${cap(unit)} ${span.head.toLowerCase()}`, text: oneLine(parts), kind: "exact" };
}

function average({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const title = `Average bill ${span.head.toLowerCase()}`;
  if (!t.orders) return { title, text: `No ${unitOf(kind)} ${span.words} yet, so there is no average`, kind: "exact" };
  return { title, text: `Average bill ${span.words}: ${inr(Math.round(t.sales / t.orders / 100) * 100)}, from ${inr(t.sales)} over ${units(t.orders, kind)}.`, kind: "exact" };
}

function customers({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const fresh = Object.values(scope.world.customers).filter((c) => c.shopId === scope.shopId && inSpan(c.firstAt, span)).length;
  const single = span.from === span.to;
  const head = single ? `Customers ${span.words}: ${count(t.visits)}.` : `Customer visits ${span.words}: ${count(t.visits)}, over ${units(t.orders, kind)}.`;
  const parts = [head, single ? "Each phone number counts once, and each bill without a number counts as one." : "A customer who came on two days counts twice."];
  if (fresh) parts.push(`${plural(fresh, "new customer")} gave their number for the first time.`);
  return { title: `Customers ${span.head.toLowerCase()}`, text: oneLine(parts), kind: "exact" };
}

function payments({ scope }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const all = Object.values(t.paid).reduce((a, b) => a + (b ?? 0), 0);
  const split = (["UPI", "CASH", "ONLINE"] as PayMethod[]).filter((m) => t.paid[m]).map((m) => `${inr(t.paid[m]!)} by ${PAY_WORD[m]}`);
  const parts = [`Money received ${span.words}: ${inr(all)}${split.length > 1 ? `, ${listWords(split)}` : split.length ? ` by ${split[0].split(" by ")[1]}` : ""}.`];
  if (!all) parts[0] = `No payments recorded ${span.words}.`;
  parts.push("Refunds are taken out; payments count on the day they came in.");
  return { title: `Payments ${span.head.toLowerCase()}`, text: oneLine(parts), kind: "exact" };
}

function unpaid({ scope, kind, u }: Ctx): Out {
  const span = u.period && u.period !== "tomorrow" ? spanOf(u.period, scope.now) : null;
  const list = unpaidOf(scope, span);
  const where = span ? ` ${span.words}` : "";
  const held = heldFrom(scope.now);
  // Days older than the device holds can't be called paid: their finished orders aren't here.
  const short = span && span.from < held;
  if (!list.length && short && span.to < held) return { title: "Not paid yet", text: `I can't check ${unitOf(kind)}${where}: this device keeps 14 days of ${unitOf(kind)}, from ${shortDate(held)}`, kind: "none" };
  if (!list.length && short) return { title: "Not paid yet", text: `Every ${unitOf(kind, 1)} ${heldWords(span, held, istDay(scope.now))} is paid; this device keeps 14 days of ${unitOf(kind)}, so I can't check the days before that`, kind: "exact" };
  if (!list.length) return { title: "Not paid yet", text: `Every ${unitOf(kind, 1)}${where} is paid`, kind: "exact" };
  const sum = list.reduce((s, o) => s + o.total, 0);
  const named = list.slice(0, 3).map((o) => `#${o.token} ${who(o)} ${inr(o.total)} (${istDay(o.createdAt) === istDay(scope.now) ? "today" : shortDate(istDay(o.createdAt))})`);
  const parts = [`${plural(list.length, `${unitOf(kind, 1)} is`, `${unitOf(kind)} are`)} not paid yet${where}, ${inr(sum)} in all: ${listWords(named)}${list.length > 3 ? ` and ${count(list.length - 3)} more` : ""}.`];
  const claims = list.filter((o) => o.claim?.open).length;
  if (claims) parts.push(`${plural(claims, "customer says", "customers say")} they paid by UPI; check your UPI app and confirm them in Orders.`);
  if (!span) parts.push("This covers the last 14 days.");
  else if (short) parts.push(`This device keeps 14 days of ${unitOf(kind)}, from ${shortDate(held)}, so older unpaid ones may be missing.`);
  return { title: "Not paid yet", text: oneLine(parts), kind: "exact" };
}

function waiting({ scope, kind }: Ctx): Out {
  const open = ordersOf(scope).filter((o) => ["NEW", "ACCEPTED", "PREPARING", "READY"].includes(o.status));
  const fresh = open.filter((o) => o.status === "NEW").sort((a, b) => a.createdAt - b.createdAt);
  const going = open.length - fresh.length;
  const unit = unitOf(kind);
  if (!open.length) return { title: `Open ${unit}`, text: `No ${unit} are waiting right now`, kind: "exact" };
  const parts = [fresh.length ? `${units(fresh.length, kind)} waiting for you to accept: ${listWords(fresh.slice(0, 4).map((o) => `#${o.token}`))}${fresh.length > 4 ? ` and ${count(fresh.length - 4)} more` : ""}.` : `None waiting to be accepted.`];
  if (going) parts.push(`${count(going)} more accepted and not yet done.`);
  return { title: `Open ${unit}`, text: oneLine(parts), kind: "exact" };
}

function cancelled({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const title = `Cancelled ${span.head.toLowerCase()}`;
  if (!t.cancelled) return { title, text: `No ${unitOf(kind)} were cancelled ${span.words}`, kind: "exact" };
  const parts = [`${plural(t.cancelled, `${unitOf(kind, 1)} was`, `${unitOf(kind)} were`)} cancelled ${span.words}, ${inr(t.cancelledSales)} in all.`];
  const rows = ordersOf(scope).filter((o) => o.status === "CANCELLED" && inSpan(o.createdAt, span));
  const reasons = new Map<string, number>();
  for (const o of rows) reasons.set(o.cancelReason || "no reason given", (reasons.get(o.cancelReason || "no reason given") ?? 0) + 1);
  const top = [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (top.length) parts.push(`Reasons: ${listWords(top.map(([r, n]) => `${lower(r)} (${count(n)})`))}${rows.length < t.cancelled ? `, from the ${count(rows.length)} in the last 14 days` : ""}.`);
  if (t.orders) parts.push(`That is ${Math.round((t.cancelled / (t.cancelled + t.orders)) * 100)}% of all ${unitOf(kind)} placed.`);
  return { title, text: oneLine(parts), kind: "exact" };
}

function ratings({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const span = spanOf(period, scope.now);
  const title = `Ratings ${span.head.toLowerCase()}`;
  if (kind === "clinic") return { title: "Ratings", text: "Patients don't rate clinics in VyapaarMate, so there are no ratings to show", kind: "none" };
  const t = totals(scope, span);
  if (!t.rated) return { title, text: `No ratings on ${unitOf(kind)} from ${span.words} yet`, kind: "exact" };
  const parts = [`${(t.stars / t.rated).toFixed(1)} of 5 from ${plural(t.rated, "rating")} on ${unitOf(kind)} from ${span.words}.`];
  const low = ordersOf(scope)
    .filter((o) => o.rating && o.rating.stars <= 2 && inSpan(o.createdAt, span))
    .sort((a, b) => b.rating!.at - a.rating!.at);
  if (low.length) parts.push(`${plural(low.length, "was", "were")} 2 stars or less${low[0].rating!.note ? `; the latest said "${low[0].rating!.note.slice(0, 80)}"` : ""}.`);
  return { title, text: oneLine(parts), kind: "exact" };
}

function offers({ scope, kind }: Ctx, period: Exclude<Period, "tomorrow">): Out {
  const today = istDay(scope.now);
  const all = Object.values(scope.world.offers).filter((o) => o.shopId === scope.shopId);
  const on = all.filter((o) => offerState(o, today) === "on");
  const later = all.filter((o) => offerState(o, today) === "later");
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const parts = [
    on.length
      ? `${plural(on.length, "offer is", "offers are")} on: ${listWords(on.map((o) => `${o.code}, ${offerWords(o, today)}, used ${plural(o.uses, "time")} in all`))}.`
      : "No offers are on right now; you can add one in Offers."
  ];
  if (later.length) parts.push(`Coming up: ${listWords(later.map((o) => `${o.code}, ${offerWords(o, today)}`))}.`);
  if (t.offerOrders) parts.push(`${cap(span.words)}, ${units(t.offerOrders, kind)} used an offer and ${inr(t.discount)} was taken off bills.`);
  else if (t.discount) parts.push(`${cap(span.words)}, ${inr(t.discount)} was taken off bills as discounts.`);
  return { title: "Offers", text: oneLine(parts), kind: "exact" };
}

function items({ scope }: Ctx, period: Exclude<Period, "tomorrow">, worst: boolean): Out {
  const span = spanOf(period, scope.now);
  const t = totals(scope, span);
  const title = `${worst ? "Slowest items" : "Best sellers"} ${span.head.toLowerCase()}`;
  if (!t.items.size) return { title, text: `Nothing sold ${span.words} yet`, kind: "exact" };
  const sold = [...t.items].sort((a, b) => b[1].qty - a[1].qty || b[1].money - a[1].money);
  const say = ([name, v]: (typeof sold)[number]) => `${name}, ${count(v.qty)} sold for ${inr(v.money)}`;
  // Semicolons between items: item names often have commas or brackets of their own ("Idli (2)").
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join("; ")}; and ${xs[xs.length - 1]}` : xs[0]);
  const parts: string[] = [];
  if (!worst) {
    parts.push(`Most sold ${span.words}: ${list(sold.slice(0, 3).map(say))}.`);
    const byMoney = [...sold].sort((a, b) => b[1].money - a[1].money)[0];
    if (byMoney[0] !== sold[0][0]) parts.push(`${byMoney[0]} brought in the most money, ${inr(byMoney[1].money)}.`);
  } else {
    parts.push(`Sold least ${span.words}: ${list(sold.slice(-3).reverse().map(say))}.`);
    const names = new Set(t.items.keys());
    const none = Object.values(scope.world.items).filter((i) => i.shopId === scope.shopId && i.available && !names.has(i.name));
    if (none.length && !t.noDetail) parts.push(`Not sold at all: ${listWords(none.slice(0, 5).map((i) => i.name))}${none.length > 5 ? ` and ${count(none.length - 5)} more` : ""}.`);
  }
  if (t.noDetail) parts.push(`Item details are missing for ${plural(t.noDetail, "day")}, so those days are left out.`);
  return { title, text: oneLine(parts), kind: "exact" };
}

function stock({ scope }: Ctx): Out {
  const mine = Object.values(scope.world.items).filter((i) => i.shopId === scope.shopId);
  const counted = mine.filter((i) => i.stock !== null);
  const out = mine.filter((i) => !i.available || i.stock === 0);
  const low = counted.filter((i) => i.available && (i.stock ?? 0) > 0 && (i.stock ?? 0) <= 5).sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  const parts: string[] = [];
  if (low.length) parts.push(`Running low: ${listWords(low.slice(0, 6).map((i) => `${i.name}, ${count(i.stock ?? 0)} left`))}.`);
  if (out.length) parts.push(`Marked sold out: ${listWords(out.slice(0, 6).map((i) => i.name))}${out.length > 6 ? ` and ${count(out.length - 6)} more` : ""}.`);
  if (!parts.length) parts.push(counted.length ? `Nothing is running low; every item you count has more than 5 left.` : "You don't count stock for any item yet; turn on stock for an item in Menu and Mitra will watch it.");
  return { title: "Stock", text: oneLine(parts), kind: "exact" };
}

function busy({ scope, kind }: Ctx, period: Period | null): Out {
  const days = pastDays(scope).filter((d) => {
    if (!period || period === "tomorrow" || period === "today") return d.day >= istDay(scope.now - 28 * 86_400_000);
    const span = spanOf(period, scope.now);
    return d.day >= span.from && d.day <= span.to;
  });
  const r = rush(hourly(days));
  if (!r) return { title: "Busy hours", text: `I need a few days of ${unitOf(kind)} before I can see your busy hours`, kind: "none" };
  const parts = [`Your busiest stretch is ${hourSpan(r.start, r.end)}, about ${count(Math.round(r.perHour))} ${unitOf(kind)} an hour${r.second ? `, with a smaller peak from ${hourSpan(r.second.start, r.second.end)}` : ""}.`];
  const weekend = rush(hourly(days.filter((d) => d.weekday === 0 || d.weekday === 6)));
  const weekday = rush(hourly(days.filter((d) => d.weekday !== 0 && d.weekday !== 6)));
  if (weekend && weekday && weekend.start !== weekday.start) parts.push(`On weekends it starts at ${hourWord(weekend.start)}, on weekdays at ${hourWord(weekday.start)}.`);
  if (r.perHour >= 12 && kind && !isService(kind)) parts.push("Suggestion: two people on the counter then.");
  parts.push(`From ${plural(days.length, "earlier day")}.`);
  return { title: "Busy hours", text: oneLine(parts), kind: "exact" };
}

/** The next 7 days' forecasts added up, or null until there are enough earlier days. */
function nextWeek(scope: Scope): { low: number; high: number } | null {
  const days = pastDays(scope);
  const today = istDay(scope.now);
  const next = Array.from({ length: 7 }, (_, i) => forecastDay(days, addDays(today, i + 1)));
  if (next.some((f) => !f)) return null;
  return { low: next.reduce((s, f) => s + f!.low, 0), high: next.reduce((s, f) => s + f!.high, 0) };
}

function forecast({ scope, kind }: Ctx, period: Period | null): Out {
  const days = pastDays(scope);
  const today = istDay(scope.now);
  const unit = unitOf(kind);
  if (period === "week" || period === "last7") {
    const week = nextWeek(scope);
    if (!week) return { title: "Forecast for the next 7 days", text: `I need at least 3 earlier days of ${unit} before I forecast; so far I have ${plural(days.length, "day")}`, kind: "none" };
    const { low, high } = week;
    return { title: "Forecast for the next 7 days", text: oneLine([`Next 7 days: ${rangeWords({ low, high })} ${unit} in all.`, "A range from your own earlier days, not a promise; holidays and weather move it."]), kind: "forecast" };
  }
  const day = period === "today" ? today : addDays(today, 1);
  const f = forecastDay(days, day);
  const title = `Forecast for ${day === today ? "today" : "tomorrow"}`;
  if (!f) return { title, text: `I need at least 3 earlier days of ${unit} before I forecast; so far I have ${plural(days.length, "day")}`, kind: "none" };
  const parts = [`${day === today ? "Today" : `Tomorrow, ${WEEKDAYS[f.weekday]},`} I expect ${rangeWords(f)} ${unit}${f.sales.high ? `, about ${inr(f.sales.low)} to ${inr(f.sales.high)}` : ""}.`];
  if (day === today) parts.push(`So far ${count(totals(scope, { from: today, to: today }).orders)}.`);
  const basis = f.basis === "weekday" ? `your last ${plural(f.used, WEEKDAYS[f.weekday])}` : f.basis === "weekend" ? "your recent weekends" : f.basis === "weekdays" ? "your recent weekdays" : "your earlier days";
  parts.push(`A range from ${basis}, not a promise; holidays and weather move it.`);
  return { title, text: oneLine(parts), kind: "forecast" };
}

function prep(ctx: Ctx): Out {
  const { scope, kind } = ctx;
  if (kind && isService(kind)) return { ...bookings(ctx, "tomorrow"), title: "Tomorrow" };
  const days = pastDays(scope);
  const tomorrow = addDays(istDay(scope.now), 1);
  const f = forecastDay(days, tomorrow);
  if (kind === "kirana") {
    const s = stock(ctx);
    const mix = items(ctx, "last7", false);
    return { title: "What to restock", text: oneLine([s.text.endsWith(".") ? s.text : `${s.text}.`, mix.text]), kind: "suggestion" };
  }
  if (!f) return { title: "What to make tomorrow", text: `I need at least 3 earlier days of orders before I suggest amounts; so far I have ${plural(days.length, "day")}`, kind: "none" };
  const plan = prepPlan(scope, days, f, 4);
  const parts = [`Tomorrow, ${WEEKDAYS[f.weekday]}, I expect ${rangeWords(f)} orders.`];
  if (plan.length) parts.push(`Suggestion: ${listWords(plan.map((p) => `${rangeWords(p)} ${lower(p.name)}`))}.`);
  else parts.push("I need about 8 orders with items before I suggest amounts.");
  const tracked = trackedItem(scope.world, scope.shopId);
  const out = days.slice(-7).filter((d) => d.soldOutAt);
  if (tracked && out.length) parts.push(`${tracked.name} sold out by ${out[out.length - 1].soldOutAt} on ${count(out.length)} of the last ${count(Math.min(7, days.length))} days, so a little extra may help.`);
  parts.push("Amounts are suggestions from your own orders.");
  return { title: "What to make tomorrow", text: oneLine(parts), kind: "suggestion" };
}

function bookings({ scope, kind }: Ctx, period: Period | null): Out {
  const today = istDay(scope.now);
  const day = period === "tomorrow" ? addDays(today, 1) : period === "yesterday" ? addDays(today, -1) : today;
  const span = period && period !== "tomorrow" && period !== "today" && period !== "yesterday" ? spanOf(period, scope.now) : { from: day, to: day, words: day === today ? "today" : day > today ? "tomorrow" : "yesterday", head: "" };
  const when = (o: Order) => o.slot ?? o.createdAt;
  const list = ordersOf(scope)
    .filter((o) => o.status !== "CANCELLED" && (o.slot || (kind && isService(kind))) && inSpan(when(o), span))
    .sort((a, b) => when(a) - when(b));
  const word = kind === "clinic" ? "appointments" : "bookings";
  const title = `${cap(word)} ${span.words.split(" (")[0]}`;
  // Finished bookings older than the device holds aren't here, so an older span can't be counted whole.
  const held = heldFrom(scope.now);
  const short = span.from < held;
  if (!list.length && short && span.to < held) return { title, text: `I can't count ${word} ${span.words}: this device keeps 14 days of ${word}, from ${shortDate(held)}`, kind: "none" };
  if (!list.length && short) return { title, text: `No ${word} ${heldWords(span, held, today)}; this device keeps 14 days of ${word}, so I can't count the days before that`, kind: "exact" };
  if (!list.length) return { title, text: `No ${word} ${span.words}`, kind: "exact" };
  const parts = [`${cap(word)} ${span.words}: ${count(list.length)}.`];
  const next = list.filter((o) => when(o) >= scope.now && o.status !== "DELIVERED").slice(0, 3);
  if (next.length) parts.push(`Next: ${listWords(next.map((o) => `${timeIST(when(o))} ${who(o)}${o.lines[0] ? ` (${o.lines[0].name})` : ""}`))}.`);
  const done = list.filter((o) => o.status === "DELIVERED").length;
  const missed = list.filter((o) => o.noShow).length;
  if (done) parts.push(`${count(done)} done.`);
  if (missed) parts.push(`${plural(missed, "no-show")}.`);
  if (short) parts.push(`This device keeps 14 days of ${word}, from ${shortDate(held)}, so earlier ones aren't counted.`);
  return { title, text: oneLine(parts), kind: "exact" };
}

function regulars({ scope }: Ctx): Out {
  const { agreed, others } = awayRegulars(scope);
  const total = agreed.length + others;
  if (!total) return { title: "Regulars", text: "Every regular has ordered in the last week; nobody to bring back right now", kind: "exact" };
  const named = agreed.slice(0, 3).map((r) => (r.usual ? `${r.customer.name} (usually ${r.usual})` : r.customer.name));
  const parts = [`${plural(total, "regular hasn't", "regulars haven't")} ordered in over a week${named.length ? `: ${listWords(named)}${agreed.length > 3 ? ` and ${count(agreed.length - 3)} more` : ""}` : ""}.`];
  parts.push(agreed.length ? `${count(agreed.length)} agreed to offers; open Regulars to approve a short note, nothing is sent until you tap Approve.` : "None agreed to offers, so Mitra doesn't suggest messaging them.");
  return { title: "Regulars to bring back", text: oneLine(parts), kind: "exact" };
}

function price({ scope }: Ctx): Out {
  const tip = priceTip(scope, pastDays(scope));
  if (!tip) return { title: "Prices", text: "I don't have enough orders yet to suggest a price change; I need about 15 orders and 3 earlier days", kind: "none" };
  return {
    title: "A price to test",
    text: `${tip.name} is ${inr(tip.from)} and is in ${tip.part >= 0.095 ? `${Math.round(tip.part * 10)} in 10` : "some"} orders. Suggestion: try ${inr(tip.to)} for two weeks and compare. My estimate is ${inr(tip.gainLow)} to ${inr(tip.gainHigh)} more a week if fewer than 1 in 10 people skip it, but the test is what tells you.`,
    kind: "suggestion"
  };
}

// ---------- the main figure in Telugu and Hindi ----------

const LOCAL = {
  te: {
    period: { today: "ఈరోజు", yesterday: "నిన్న", tomorrow: "రేపు", week: "ఈ వారం", lastWeek: "గత వారం", last7: "గత 7 రోజులు", month: "ఈ నెల", lastMonth: "గత నెల" },
    sales: "అమ్మకాలు",
    orders: "ఆర్డర్లు",
    bookings: "బుకింగ్‌లు",
    customers: "కస్టమర్లు",
    average: "సగటు బిల్లు",
    received: "వచ్చిన డబ్బు",
    cash: "నగదు",
    unpaid: "ఇంకా చెల్లించనివి",
    cancelled: "రద్దైనవి",
    waiting: "ఒప్పుకోవాల్సినవి",
    forecast: "అంచనా",
    next7: "వచ్చే 7 రోజులు",
    to: "నుండి"
  },
  hi: {
    period: { today: "आज", yesterday: "कल", tomorrow: "कल", week: "इस हफ्ते", lastWeek: "पिछले हफ्ते", last7: "पिछले 7 दिन", month: "इस महीने", lastMonth: "पिछले महीने" },
    sales: "बिक्री",
    orders: "ऑर्डर",
    bookings: "बुकिंग",
    customers: "ग्राहक",
    average: "औसत बिल",
    received: "मिला पैसा",
    cash: "नकद",
    unpaid: "बाकी भुगतान",
    cancelled: "रद्द",
    waiting: "स्वीकार करने बाकी",
    forecast: "अनुमान",
    next7: "अगले 7 दिन",
    to: "से"
  }
} as const;

/** "ఈరోజు అమ్మకాలు: ₹2,289, 16 ఆర్డర్లు": the main figure, from the same numbers as the English answer. */
function localOf(u: Understood, scope: Scope, kind: ShopKind | undefined): string | undefined {
  if (u.script !== "te" && u.script !== "hi") return undefined;
  const L = LOCAL[u.script];
  const unit = kind && isService(kind) ? L.bookings : L.orders;
  const period = (u.period && u.period !== "tomorrow" ? u.period : "today") as Exclude<Period, "tomorrow">;
  const t = () => totals(scope, spanOf(period, scope.now));
  const when = L.period[period];
  switch (u.topic) {
    case "sales": {
      const x = t();
      return `${when} ${L.sales}: ${inr(x.sales)}, ${count(x.orders)} ${unit}`;
    }
    case "orders":
      return u.period === "tomorrow" ? undefined : `${when} ${unit}: ${count(t().orders)}`;
    case "customers":
      return `${when} ${L.customers}: ${count(t().visits)}`;
    case "average": {
      const x = t();
      return x.orders ? `${when} ${L.average}: ${inr(Math.round(x.sales / x.orders / 100) * 100)}` : undefined;
    }
    case "payments": {
      const x = t().paid;
      const all = (x.UPI ?? 0) + (x.CASH ?? 0) + (x.ONLINE ?? 0);
      return `${when} ${L.received}: ${inr(all)} (UPI ${inr(x.UPI ?? 0)}, ${L.cash} ${inr(x.CASH ?? 0)}${x.ONLINE ? `, online ${inr(x.ONLINE)}` : ""})`;
    }
    case "cancelled":
      return `${when} ${L.cancelled}: ${count(t().cancelled)}`;
    case "unpaid": {
      // The same orders as the English answer; none where the asked days reach past what the device holds.
      const span = u.period && u.period !== "tomorrow" ? spanOf(u.period, scope.now) : null;
      if (span && span.from < heldFrom(scope.now)) return undefined;
      const list = unpaidOf(scope, span);
      return `${span ? `${when} ` : ""}${L.unpaid}: ${count(list.length)} ${unit}, ${inr(list.reduce((s, o) => s + o.total, 0))}`;
    }
    case "waiting":
      return `${L.waiting}: ${count(ordersOf(scope).filter((o) => o.status === "NEW").length)} ${unit}`;
    case "forecast": {
      // The same range as the English answer: the next 7 days added up when the week was asked.
      if (u.period === "week" || u.period === "last7") {
        const w = nextWeek(scope);
        return w ? `${L.next7} ${L.forecast}: ${rangeWords(w).replace(" to ", ` ${L.to} `)} ${unit}` : undefined;
      }
      const f = forecastDay(pastDays(scope), addDays(istDay(scope.now), u.period === "today" ? 0 : 1));
      return f ? `${L.period[u.period === "today" ? "today" : "tomorrow"]} ${L.forecast}: ${rangeWords(f).replace(" to ", ` ${L.to} `)} ${unit}` : undefined;
    }
    default:
      return undefined;
  }
}

/** What each topic means when no day was said. */
const DEFAULT_PERIOD: Partial<Record<Topic, Exclude<Period, "tomorrow">>> = { best: "last7", worst: "last7", ratings: "month", offers: "today" };

/** How to get more business: the grow plan, the same as on the Today board. */
function grow({ scope }: Ctx): Out {
  const plan = growPlan(scope, pastDays(scope));
  if (!plan) return { title: "Growing your shop", text: "I can't see this shop's records on this device yet. Open Mitra again in a moment.", kind: "none" };
  return { title: "What would help most now", text: growAnswer(plan), kind: "suggestion" };
}

/** Answers a question from the shop's rows. Topic null: Mitra didn't place it (the language model may). */
export function answerQuestion(question: string, scope: Scope): MitraAnswer {
  return answerFor(understand(question), scope);
}

export function answerFor(u: Understood, scope: Scope): MitraAnswer {
  const shop = scope.world.shops[scope.shopId];
  const ctx: Ctx = { scope, shop, kind: shop?.kind, u };
  const asked = u.period === "tomorrow" ? null : u.period;
  const p = (topic: Topic) => asked ?? DEFAULT_PERIOD[topic] ?? "today";
  const out = ((): Out | null => {
    switch (u.topic) {
      case "sales":
        return sales(ctx, p("sales"));
      case "orders":
        return u.period === "tomorrow" ? forecast(ctx, "tomorrow") : orders(ctx, p("orders"));
      case "average":
        return average(ctx, p("average"));
      case "customers":
        return customers(ctx, p("customers"));
      case "payments":
        return payments(ctx, p("payments"));
      case "unpaid":
        return unpaid(ctx);
      case "waiting":
        return waiting(ctx);
      case "cancelled":
        return cancelled(ctx, p("cancelled"));
      case "ratings":
        return ratings(ctx, p("ratings"));
      case "offers":
        return offers(ctx, p("offers"));
      case "best":
        return items(ctx, p("best"), false);
      case "worst":
        return items(ctx, p("worst"), true);
      case "stock":
        return stock(ctx);
      case "busy":
        return busy(ctx, u.period);
      case "forecast":
        return forecast(ctx, u.period);
      case "prep":
        return prep(ctx);
      case "bookings":
        return bookings(ctx, u.period);
      case "regulars":
        return regulars(ctx);
      case "price":
        return price(ctx);
      case "grow":
        return grow(ctx);
      default:
        return null;
    }
  })();
  if (!out) return { ...u, title: "", text: "", kind: "none" };
  const local = out.kind === "none" ? undefined : localOf(u, scope, ctx.kind);
  return { ...u, ...out, ...(local ? { local } : {}) };
}

/** What an answer rests on, shown under it. */
export const BASIS: Record<AnswerKind, string> = {
  exact: "Counted from your shop's records. Nothing from other shops.",
  forecast: "A forecast from your shop's orders, not a promise. Nothing from other shops.",
  suggestion: "A suggestion from your shop's orders. Nothing from other shops.",
  none: "Nothing from other shops"
};

/** Said when a question isn't placed and no model answers it. */
export const FALLBACK =
  "I can answer about your sales, orders, items, customers, payments and busy hours. Try one of the questions below, in Telugu, Hindi or English. I only look at your shop's records, nothing from other shops.";

/** Questions that always answer exactly, for the business's kind: shown when a question isn't placed. */
export function suggestions(kind: ShopKind | undefined): string[] {
  const grow = "How can I grow my business";
  if (kind === "clinic") return [grow, "How many patients today", "Next appointments", "Who hasn't paid", "Busy hours"];
  if (kind === "salon") return [grow, "Bookings today", "Sales this week", "Who hasn't paid", "Regulars to bring back"];
  if (kind === "kirana") return [grow, "Sales today", "What is running low", "Best sellers this week", "Who hasn't paid"];
  return [grow, "Sales today", "What should I make tomorrow", "Best sellers this week", "Who hasn't paid"];
}
