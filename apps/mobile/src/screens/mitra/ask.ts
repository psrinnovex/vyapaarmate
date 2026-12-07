import { istDay, isService, type ShopKind } from "@shared/sync/model";
import { count, inr } from "@shared/sync/format";
import {
  awayRegulars,
  forecastDay,
  hourly,
  isWeekend,
  itemMix,
  lastWeek,
  liveOrders,
  prepPlan,
  priceTip,
  rush,
  trackedItem,
  type Day,
  type Scope,
} from "./engine";
import { addDays, hourSpan, hourWord, listWords, lower, plural, rangeShort, rangeWords, share, WEEKDAYS, WEEKDAYS_SHORT } from "./words";

/**
 * Ask Mitra (AI2): questions are matched by keywords in English, Telugu or Hindi, as on the
 * website (screens/console/parts/ask-engine.tsx), and answered from the shop's own numbers. Answers
 * are forecasts and suggestions worded as such; when the numbers aren't there, the answer says so.
 */

export type Intent = "tomorrow" | "regulars" | "price" | "sales" | "busy" | "best";

/** Checked in this order, with the website's keywords. */
export const INTENTS: { id: Intent; keys: RegExp }[] = [
  { id: "tomorrow", keys: /tomorrow|make|prep|రేపు|कल/i },
  { id: "regulars", keys: /regular|stopped|coming|miss/i },
  { id: "price", keys: /coffee|price|charge|rate/i },
  { id: "sales", keys: /sales|drop|down|sold|అమ్మకాలు|बिक्री/i },
  { id: "busy", keys: /busy|staff|hour|rush/i },
  { id: "best", keys: /best|top|item|popular/i },
];

export const FALLBACK =
  "I can answer questions about your own sales, items, customers and busy hours. Try one of the questions below, or ask in Telugu, Hindi or English. I only look at your shop's orders, nothing from other shops.";

export const SUGGESTED = ["What should I make tomorrow?", "Which regulars stopped coming?", "Is my coffee price right?"];

/** The spoken question the voice demo sends (the website's), with its English. */
export const SPOKEN = { q: "రేపు ఏమి ఎంత తయారు చేయాలి?", en: "What should I make tomorrow, and how much?" };

export interface Answer {
  intent: Intent | null;
  text: string;
  /** What the answer rests on, shown under it. */
  basis: string;
  /** Sales by day, for the sales answer; `low` marks days well under the week's average. */
  chart?: { label: string; value: number; low: boolean }[];
  /** The answer in Telugu, for "Listen in Telugu". */
  telugu?: string;
}

export const intentOf = (q: string) => INTENTS.find((x) => x.keys.test(q))?.id ?? null;

const FORECAST_BASIS = "A forecast from your shop's orders, not a promise. Nothing from other shops.";

function unitWord(kind: ShopKind | undefined) {
  return kind === "clinic" ? "patients" : kind === "salon" ? "visits" : "orders";
}

/** Answers a question from the shop's days and orders. */
export function answer(question: string, scope: Scope, days: Day[]): Answer {
  const intent = intentOf(question);
  const kind = scope.world.shops[scope.shopId]?.kind;
  const seen = days.reduce((s, d) => s + d.orders, 0) + liveOrders({ ...scope, since: Math.max(scope.since ?? 0, Date.parse(`${istDay(scope.now)}T00:00:00+05:30`)) }).length;
  const facts = `From ${plural(seen, "order")} in your shop. Nothing from other shops.`;
  switch (intent) {
    case "tomorrow":
      return { intent, text: tomorrowText(scope, days, kind), basis: FORECAST_BASIS };
    case "regulars":
      return { intent, text: regularsText(scope), basis: facts };
    case "price":
      return { intent, text: priceText(scope, days), basis: FORECAST_BASIS };
    case "sales":
      return { intent, ...salesText(scope, days), basis: facts };
    case "busy":
      return { intent, text: busyText(days, kind), basis: facts };
    case "best":
      return { intent, text: bestText(scope), basis: facts };
    default:
      return { intent: null, text: FALLBACK, basis: "Nothing from other shops" };
  }
}

function tomorrowText(scope: Scope, days: Day[], kind: ShopKind | undefined) {
  const today = istDay(scope.now);
  const tomorrow = addDays(today, 1);
  const f = forecastDay(days, tomorrow);
  if (!f) return `I need at least 3 earlier days of orders before I can forecast tomorrow. So far I have ${plural(days.length, "day")}.`;
  const unit = unitWord(kind);
  const t = forecastDay(days, today);
  const parts = [`Tomorrow is a ${WEEKDAYS[f.weekday]}. My forecast is ${rangeWords(f)} ${unit}${t ? `, against ${rangeWords(t)} for today` : ""}.`];
  if (kind && !isService(kind)) {
    const plan = prepPlan(scope, days, f, 3);
    if (plan.length) parts.push(`Suggestion: about ${listWords(plan.map((p) => `${rangeWords(p)} ${lower(p.name)}`))}.`);
    else parts.push("I need about 8 orders with items before I suggest amounts.");
    const tracked = trackedItem(scope.world, scope.shopId);
    const out = days.slice(-7).filter((d) => d.soldOutAt);
    if (tracked && out.length) parts.push(`${tracked.name} sold out by ${out[out.length - 1].soldOutAt} on ${out.length} of the last ${Math.min(7, days.length)} days, so a little extra may help.`);
  }
  parts.push("This is a range, not a promise; rain or a holiday can move it.");
  return parts.join(" ");
}

function regularsText(scope: Scope) {
  const { agreed, others } = awayRegulars(scope);
  const total = agreed.length + others;
  if (!total) return "Everyone who has ordered from you came in during the last week. Nobody to bring back right now.";
  const named = agreed.slice(0, 3).map((r) => (r.usual ? `${r.customer.name} (usually ${r.usual})` : r.customer.name));
  const who = named.length ? `: ${listWords(named)}${agreed.length > 3 ? ` and ${plural(agreed.length - 3, "more")}` : ""}` : "";
  const lead = total === 1 ? "1 customer hasn't ordered in over a week" : `${count(total)} customers haven't ordered in over a week`;
  const agreedWords = agreed.length === total ? (total === 1 ? "They agreed to offers." : "All of them agreed to offers.") : `${count(agreed.length)} of them agreed to offers.`;
  const next = agreed.length ? " If you want, open Regulars and approve a short note to them; nothing is sent until you tap Approve." : " None agreed to offers, so Mitra doesn't suggest messaging them.";
  return `${lead}${who}. ${agreedWords}${next}`;
}

function priceText(scope: Scope, days: Day[]) {
  const tip = priceTip(scope, days);
  if (!tip) return "I don't have enough orders yet to suggest a price change. I look for a low-priced item that most orders have, and need about 15 orders and 3 earlier days first.";
  return `${tip.name} is ${inr(tip.from)} and is in ${share(tip.part)} orders. A suggestion: try ${inr(tip.to)} for two weeks as a test and compare. My estimate is ${inr(tip.gainLow)} to ${inr(tip.gainHigh)} more a week if fewer than 1 in 10 people skip it, but the test is what tells you.`;
}

function salesText(scope: Scope, days: Day[]): Pick<Answer, "text" | "chart" | "telugu"> {
  const w = lastWeek(days, scope.now);
  if (!w.days.length) return { text: "I don't have any earlier days yet. Sales show here from tomorrow." };
  const parts = [`From ${rangeShort(w.days[0].day, w.days[w.days.length - 1].day)} sales were ${inr(w.sales)} from ${plural(w.orders, "order")}.`];
  let te = `ఈ వారం అమ్మకాలు ${Math.round(w.sales / 100)} రూపాయలు. ఆర్డర్లు ${w.orders}.`;
  if (w.prev && w.prev.sales) {
    const diff = w.sales - w.prev.sales;
    const pct = Math.round((Math.abs(diff) / w.prev.sales) * 100);
    parts.push(diff === 0 ? `That is the same as the 7 days before.` : `That is ${inr(Math.abs(diff))} (${pct}%) ${diff > 0 ? "up" : "down"} on the 7 days before, ${inr(w.prev.sales)}.`);
    te += ` గత వారం కంటే ${pct} శాతం ${diff >= 0 ? "ఎక్కువ" : "తక్కువ"}.`;
  } else {
    parts.push("I don't have the 7 days before to compare yet.");
  }
  if (w.days.length >= 2) {
    const sorted = [...w.days].sort((a, b) => b.sales - a.sales);
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    parts.push(`The best day was ${WEEKDAYS[best.weekday]} with ${inr(best.sales)}; the slowest was ${WEEKDAYS[worst.weekday]} with ${inr(worst.sales)}.`);
  }
  const tracked = trackedItem(scope.world, scope.shopId);
  const out = w.days.filter((d) => d.soldOutAt);
  if (tracked && out.length) parts.push(`${tracked.name} sold out early on ${plural(out.length, "day")}.`);
  const avg = w.sales / w.days.length;
  return {
    text: parts.join(" "),
    chart: w.days.map((d) => ({ label: WEEKDAYS_SHORT[d.weekday], value: d.sales, low: d.sales < avg * 0.85 })),
    telugu: te,
  };
}

function busyText(days: Day[], kind: ShopKind | undefined) {
  const r = rush(hourly(days));
  if (!r) return "I need a few days of orders before I can see your busy hours.";
  const unit = unitWord(kind);
  const parts = [`Your busiest stretch is ${hourSpan(r.start, r.end)}, about ${count(Math.round(r.perHour))} ${unit} an hour${r.second ? `, with a smaller peak from ${hourSpan(r.second.start, r.second.end)}` : ""}.`];
  if (r.perHour >= 12 && kind && !isService(kind)) parts.push("Suggestion: two people on the counter then.");
  const weekend = rush(hourly(days.filter((d) => isWeekend(d.weekday))));
  const weekday = rush(hourly(days.filter((d) => !isWeekend(d.weekday))));
  if (weekend && weekday && weekend.start !== weekday.start)
    parts.push(`On weekends the peak starts at ${hourWord(weekend.start)}, against ${hourWord(weekday.start)} on weekdays.`);
  return parts.join(" ");
}

function bestText(scope: Scope) {
  const mix = itemMix(scope);
  if (mix.items.length < 2) return "I need more orders with items before I can compare them.";
  const byMoney = [...mix.items].sort((a, b) => b.revenue - a.revenue);
  const [top, ...rest] = byMoney;
  const next = rest.slice(0, 2).map((m) => lower(m.name));
  const least = mix.items[mix.items.length - 1];
  return `${top.name} brings in the most money, ${inr(top.revenue)} in your last ${plural(mix.orders, "order")}, then ${listWords(next)}. ${least.name} sells least, ${plural(least.qty, "sold", "sold")}.`;
}
