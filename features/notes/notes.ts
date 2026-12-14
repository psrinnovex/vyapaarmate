import { istDay, type Order, type ShopKind, type World } from "../sync/model";
import { inr } from "../sync/format";
import { FOUNDING, GRACE_DAYS, PLAN_NAMES, RENEWAL_REMINDERS, type PlanId } from "../billing/plans";
import { LOW_BALANCE_ORDERS, ordersLeft } from "../billing/fees";
import { awayRegulars, forecastDay, lastWeek, pastDays } from "../mitra/engine";
import { addDays, longDate, plural, weekdayOf } from "../mitra/words";

/**
 * The owner's notifications (B39), built from the business's own records on the website and the
 * phone alike: new orders, UPI to check, stock, low ratings, customers who say they collected,
 * WhatsApp messages that didn't go, Mitra's morning plan and weekly report, plan reminders on the
 * server's own schedule, plan payments being checked and the order fees balance. Nothing here is
 * made up: a note shows only when its record does. Read marks are kept on each device.
 */

export type NoteCat = "orders" | "money" | "account";
export type NoteLink =
  | { to: "order"; id: string; token: number }
  | { to: "money" }
  | { to: "item"; id: string; name: string }
  | { to: "customer"; id: string; name: string }
  | { to: "mitra" }
  | { to: "week" }
  | { to: "plan" };
export interface Note {
  id: string;
  cat: NoteCat;
  /** Earlier this week, not today. */
  week: boolean;
  at: number;
  title: string;
  rest?: string;
  sub: string;
  link: NoteLink;
  chip?: ["ok" | "new" | "wait" | "bad", string];
  /** A state that holds now (stock, the fees balance), shown without a time. */
  timeless?: boolean;
}

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** The morning plan is ready at 5:45 am, before most shops open (Mitra settings' default). */
const PLAN_AT = (5 * 60 + 45) * 60_000;
/** The weekly report comes on Monday at 9 am. */
const REPORT_AT = 9 * 3_600_000;

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const midnight = (day: string) => Date.parse(`${day}T00:00:00+05:30`);
const noun = (kind: ShopKind | undefined) => (kind === "salon" || kind === "clinic" ? "booking" : "order");
const unit = (kind: ShopKind | undefined) => (kind === "clinic" ? "patients" : kind === "salon" ? "visits" : "orders");
/** Clinic tokens start at 1 each day; other tokens are shown as they are. */
const tokenOf = (o: Order, kind: ShopKind | undefined) => (kind === "clinic" ? Math.max(1, o.token - 100) : o.token);

export function buildNotes(world: World, shopId: string, now: number): Note[] {
  const shop = world.shops[shopId];
  if (!shop) return [];
  const kind = shop.kind;
  const today = istDay(now);
  const dayStart = midnight(today);
  const notes: Note[] = [];
  const add = (note: Omit<Note, "week">) => {
    if (note.at > now || note.at <= now - WEEK) return;
    notes.push({ ...note, week: note.at < dayStart });
  };
  const orders = Object.values(world.orders).filter((o) => o.shopId === shopId);

  for (const o of orders) {
    const name = firstName(o.customer);
    if (istDay(o.createdAt) === today && o.status === "NEW")
      add({ id: `new:${o.id}`, cat: "orders", at: o.createdAt, title: `New ${noun(kind)} #${tokenOf(o, kind)}`, rest: `, ${name}, ${inr(o.total)}`, sub: "", link: { to: "order", id: o.id, token: o.token }, chip: ["new", "New"] });
    if (istDay(o.createdAt) === today && o.pay === "PENDING" && o.status !== "CANCELLED" && (o.method === "UPI" || o.claim?.open)) {
      const claim = o.claim?.open ? o.claim : null;
      add({
        id: `pay:${o.id}${claim ? `:${claim.at}` : ""}`,
        cat: "money",
        at: claim ? claim.at : o.createdAt + 30_000,
        title: claim ? `${name} says they paid ${inr(claim.amount)} by UPI` : `${name} is paying ${inr(o.total)} by UPI`,
        sub: `${claim?.ref ? `UPI ref ${claim.ref}. ` : ""}Check your bank app, then tap Received`,
        link: { to: "money" },
        chip: ["wait", "Check"]
      });
    }
    if (o.rating && o.rating.stars <= 3)
      add({
        id: `rated:${o.id}:${o.rating.at}`,
        cat: "account",
        at: o.rating.at,
        title: `${name} rated #${tokenOf(o, kind)}: ${o.rating.stars} of 5`,
        sub: o.rating.note || o.rating.tags.join(", ") || "No comment",
        link: { to: "order", id: o.id, token: o.token },
        chip: ["wait", "Rating"]
      });
    if (o.disputed)
      add({ id: `disputed:${o.id}`, cat: "orders", at: o.updatedAt, title: `${name} says they collected #${tokenOf(o, kind)}`, sub: "The VyapaarMate team looks at it", link: { to: "order", id: o.id, token: o.token }, chip: ["wait", "Check"] });
  }

  for (const m of Object.values(world.messages)) {
    if (m.shopId !== shopId || m.status !== "FAILED") continue;
    const c = world.customers[m.customerId];
    const who = c ? firstName(c.name) : "a customer";
    add({ id: `failed:${m.id}`, cat: "account", at: m.at, title: `WhatsApp message to ${who} didn't go`, sub: "Check their number, then send it again", link: c ? { to: "customer", id: c.id, name: c.name } : { to: "money" }, chip: ["bad", "Failed"] });
  }

  for (const i of Object.values(world.items)) {
    if (i.shopId !== shopId || i.stock === null || i.stock > 5) continue;
    add({
      id: `stock:${i.id}:${i.stock}`,
      cat: "orders",
      at: now,
      timeless: true,
      title: i.stock === 0 ? `${i.name}: sold out` : `${i.name}: ${i.stock} left`,
      sub: i.stock === 0 ? "Customers can't order it now" : "Running low",
      link: { to: "item", id: i.id, name: i.name },
      chip: [i.stock === 0 ? "bad" : "wait", "Stock"]
    });
  }

  // Mitra: the morning plan (the same range the Today board shows) and the Monday report.
  const days = pastDays({ world, shopId, now });
  const forecast = forecastDay(days, today);
  if (forecast)
    add({ id: `mitra-plan:${today}`, cat: "account", at: dayStart + PLAN_AT, title: "Mitra: today's plan is ready", sub: `${forecast.low} to ${forecast.high} ${unit(kind)} expected`, link: { to: "mitra" }, chip: ["ok", "Plan"] });
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const reportAt = midnight(monday) + REPORT_AT <= now ? midnight(monday) + REPORT_AT : midnight(addDays(monday, -7)) + REPORT_AT;
  const week = lastWeek(days, reportAt);
  if (week.orders > 0) {
    const d = week.prev ? week.sales - week.prev.sales : null;
    const vs = d === null ? "" : d === 0 ? ", the same as the week before" : `, ${d > 0 ? "up" : "down"} ${inr(Math.abs(d))} on the week before`;
    const away = awayRegulars({ world, shopId, now }).agreed.length;
    add({
      id: `weekly:${istDay(reportAt)}`,
      cat: "account",
      at: reportAt,
      title: "Your weekly report",
      sub: `${inr(week.sales)} from ${plural(week.orders, unit(kind).replace(/s$/, ""))}${vs}${away ? `; ${plural(away, "regular")} to bring back` : ""}`,
      link: { to: "week" },
      chip: ["ok", "Report"]
    });
  }

  // The plan: reminders on the days the server sends them (server/billing/service.ts).
  const plan = shop.plan?.toLowerCase() as PlanId | undefined;
  const end = shop.planEnds ?? null;
  if (plan && plan !== "free" && end) {
    const name = PLAN_NAMES[plan];
    const left = Math.ceil((end - now) / DAY);
    if (shop.planStatus === "past_due" || end <= now)
      add({ id: `plan:due:${end}`, cat: "account", at: Math.max(end, now - WEEK + 1), title: "Renew to keep your plan", sub: `${name} ended on ${longDate(istDay(end))}. Renew by ${longDate(istDay(end + GRACE_DAYS * DAY))}, or your shop moves to Free`, link: { to: "plan" }, chip: ["bad", "Due"] });
    else {
      const trial = shop.planStatus === "trialing";
      const marks: readonly number[] = trial ? FOUNDING.reminders : RENEWAL_REMINDERS;
      const mark = marks.filter((m) => left <= m).sort((a, b) => a - b)[0];
      if (mark !== undefined)
        add({
          id: `plan:${trial ? "trial" : "end"}:${end}:${mark}`,
          cat: "account",
          at: end - mark * DAY,
          title: trial ? `Free ${name} ends in ${plural(left, "day")}` : `Your ${name} period ends in ${plural(left, "day")}`,
          sub: trial ? `On ${longDate(istDay(end))} you move to Free with all your data, unless you choose to stay` : "Renew from Plan and billing, unless AutoPay is on",
          link: { to: "plan" },
          chip: ["wait", "Plan"]
        });
    }
  }
  const claim = shop.planClaim;
  if (claim) {
    const what = claim.purpose === "fees" ? "top-up" : "payment";
    const text = claim.status === "open" ? `Your ${what} of ${inr(claim.amount)} is being checked` : claim.status === "confirmed" ? `Your ${what} of ${inr(claim.amount)} is confirmed` : `Your ${what} of ${inr(claim.amount)} wasn't found`;
    add({ id: `claim:${claim.id}:${claim.status}`, cat: "money", at: claim.at, title: text, sub: claim.status === "rejected" ? "Check the reference and send it again, or write to us" : claim.status === "open" ? "The VyapaarMate team checks it, usually within a working day" : "", link: claim.purpose === "fees" ? { to: "money" } : { to: "plan" }, chip: claim.status === "rejected" ? ["bad", "Check"] : claim.status === "open" ? ["wait", "Checking"] : ["ok", "Done"] });
  }

  // The order fees balance: a state, not an event.
  const fees = shop.fees;
  if (fees) {
    const left = ordersLeft(fees);
    if (fees.paused)
      add({ id: `fees:paused:${fees.balance}`, cat: "money", at: now, timeless: true, title: "Online orders are paused", sub: "Top up your VyapaarMate balance; counter bills still work", link: { to: "money" }, chip: ["bad", "Top up"] });
    else if (left < LOW_BALANCE_ORDERS)
      add({ id: `fees:low:${left}`, cat: "money", at: now, timeless: true, title: `Balance covers ${plural(left, "more online order", "more online orders")}`, sub: "Top up so online orders don't pause", link: { to: "money" }, chip: ["wait", "Top up"] });
  }

  return notes.sort((a, b) => b.at - a.at);
}
