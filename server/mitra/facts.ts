import { query } from "@/server/db";
import { DAY_PATTERN, offerState, offerWords } from "@/features/sync/offers";
import { People, scrub } from "./privacy";

/**
 * What Mitra knows about one shop, worked out in the database from the shop's own rows: its
 * details and menu, today so far, the last 28 days by day and by hour, what sells, who stopped
 * coming, payments, cancellations and ratings. Nothing from other shops. Written as short lines
 * of plain text for the model, with money already in rupees and times in India time. Customers
 * appear as tags ([C1]), never by name, and no phone numbers, emails or UPI IDs are sent
 * (server/mitra/privacy.ts).
 */

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const inr = (paise: number) => `₹${(Math.round(paise) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const istDay = (at: number) => new Date(at + 330 * 60_000).toISOString().slice(0, 10);
const weekdayOf = (day: string) => new Date(`${day}T12:00:00+05:30`).getUTCDay();
const clean = (s: unknown, max = 80) =>
  scrub(
    String(s ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max)
  );

type Row = Record<string, unknown>;

interface DayRow {
  day: string;
  orders: number;
  sales: string;
  cancelled: number;
}

export interface ShopFacts {
  name: string;
  kind: string;
  /** The facts, one per line. */
  text: string;
  /** How many orders the numbers rest on. */
  orders: number;
  /** The customers named in the facts, as the tags the model sees. */
  people: People;
}

export async function shopFacts(shopId: string, now = Date.now()): Promise<ShopFacts | null> {
  const [shopRow] = await query<{ data: Row }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]);
  if (!shopRow) return null;
  const shop = shopRow.data;
  const since = now - 28 * DAY_MS;
  const today = istDay(now);
  const recent = `WITH o AS (
      SELECT data, to_timestamp((data->>'createdAt')::bigint / 1000.0) AT TIME ZONE 'Asia/Kolkata' AS t
      FROM vm.row WHERE tbl = 'orders' AND shop_id = $1 AND (data->>'createdAt')::bigint >= $2)`;

  const [orderDays, hours, items, top, todayRows, customers, away, pay, cancels, ratings, offers, sections, stats] = await Promise.all([
    query<DayRow>(
      `${recent} SELECT to_char(t::date, 'YYYY-MM-DD') AS day,
         count(*) FILTER (WHERE data->>'status' <> 'CANCELLED')::int AS orders,
         coalesce(sum((data->>'total')::bigint) FILTER (WHERE data->>'status' <> 'CANCELLED'), 0)::text AS sales,
         count(*) FILTER (WHERE data->>'status' = 'CANCELLED')::int AS cancelled
       FROM o GROUP BY 1 ORDER BY 1`,
      [shopId, since]
    ),
    query<{ day: string; hour: number; n: number }>(
      `${recent} SELECT to_char(t::date, 'YYYY-MM-DD') AS day, extract(hour FROM t)::int AS hour, count(*)::int AS n FROM o WHERE data->>'status' <> 'CANCELLED' GROUP BY 1, 2`,
      [shopId, since]
    ),
    query<{ data: Row }>("SELECT data FROM vm.row WHERE tbl = 'items' AND shop_id = $1 ORDER BY data->>'name' LIMIT 120", [shopId]),
    query<{ name: string; qty: number; money: string; orders: number }>(
      `${recent} SELECT l->>'name' AS name, sum((l->>'qty')::int)::int AS qty, sum((l->>'qty')::int * (l->>'price')::bigint)::text AS money, count(DISTINCT o.data->>'id')::int AS orders
       FROM o, jsonb_array_elements(o.data->'lines') l WHERE o.data->>'status' <> 'CANCELLED' GROUP BY 1 ORDER BY sum((l->>'qty')::int * (l->>'price')::bigint) DESC LIMIT 15`,
      [shopId, since]
    ),
    query<{ status: string; pay: string; n: number; money: string }>(
      `${recent} SELECT data->>'status' AS status, data->>'pay' AS pay, count(*)::int AS n, coalesce(sum((data->>'total')::bigint), 0)::text AS money FROM o WHERE to_char(t::date, 'YYYY-MM-DD') = $3 GROUP BY 1, 2`,
      [shopId, since, today]
    ),
    query<{ total: number; fresh: number }>(
      "SELECT count(*)::int AS total, count(*) FILTER (WHERE (data->>'firstAt')::bigint >= $2)::int AS fresh FROM vm.row WHERE tbl = 'customers' AND shop_id = $1",
      [shopId, since]
    ),
    query<{ data: Row }>(
      "SELECT data FROM vm.row WHERE tbl = 'customers' AND shop_id = $1 AND (data->>'orders')::int >= 3 AND (data->>'lastAt')::bigint < $2 ORDER BY (data->>'orders')::int DESC LIMIT 8",
      [shopId, now - 7 * DAY_MS]
    ),
    query<{ method: string; via: string | null; n: number; money: string }>(
      "SELECT data->>'method' AS method, data->>'via' AS via, count(*)::int AS n, coalesce(sum((data->>'amount')::bigint), 0)::text AS money FROM vm.row WHERE tbl = 'payments' AND shop_id = $1 AND (data->>'at')::bigint >= $2 AND data->>'status' = 'COMPLETED' GROUP BY 1, 2",
      [shopId, now - 7 * DAY_MS]
    ),
    query<{ reason: string; n: number }>(
      `${recent} SELECT coalesce(nullif(data->>'cancelReason', ''), 'no reason given') AS reason, count(*)::int AS n FROM o WHERE data->>'status' = 'CANCELLED' GROUP BY 1 ORDER BY 2 DESC LIMIT 4`,
      [shopId, since]
    ),
    query<{ n: number; avg: string | null; low: number }>(
      `${recent} SELECT count(*)::int AS n, avg((data->'rating'->>'stars')::numeric)::text AS avg, count(*) FILTER (WHERE (data->'rating'->>'stars')::int <= 2)::int AS low FROM o WHERE data->'rating'->>'stars' IS NOT NULL`,
      [shopId, since]
    ),
    query<{ data: Row }>("SELECT data FROM vm.row WHERE tbl = 'offers' AND shop_id = $1 AND (data->>'active')::boolean", [shopId]),
    query<{ id: string; name: string }>("SELECT id, data->>'name' AS name FROM vm.row WHERE tbl = 'categories' AND shop_id = $1", [shopId]),
    // Earlier days kept as daily totals (world.history), for days with no order rows.
    query<{ day: string; data: Row }>("SELECT day::text AS day, data FROM vm.day_stat WHERE shop_id = $1 AND day >= $2 ORDER BY day", [shopId, istDay(since)]).catch(() => [])
  ]);
  // As in the apps (screens/mitra/engine.ts): a day's stored totals win, order rows fill the other days. Today is always from orders.
  const kept = new Set(stats.filter((s) => s.day !== today).map((s) => s.day));
  const days: DayRow[] = [
    ...stats.filter((s) => kept.has(s.day)).map((s) => ({ day: s.day, orders: Number(s.data.orders ?? 0), sales: String(s.data.sales ?? 0), cancelled: 0 })),
    ...orderDays.filter((d) => !kept.has(d.day))
  ].sort((a, b) => a.day.localeCompare(b.day));
  const byHour = new Array<number>(24).fill(0);
  for (const s of stats) if (kept.has(s.day) && Array.isArray(s.data.hours)) (s.data.hours as number[]).forEach((n, h) => (byHour[h] += Number(n) || 0));
  for (const h of hours) if (!kept.has(h.day)) byHour[h.hour] += h.n;
  const soldOut = stats.filter((s) => s.data.soldOutAt).map((s) => `${s.day} ${clean(s.data.topItem, 30) || "top item"} by ${clean(s.data.soldOutAt, 8)}`);

  const lines: string[] = [];
  const kind = clean(shop.kind, 20);
  lines.push(`Shop: ${clean(shop.name)} (${kind}) in ${clean(shop.area)}, ${clean(shop.city)}.`);
  lines.push(`Today is ${WEEKDAYS[weekdayOf(today)]} ${today}; the time in India is ${new Date(now + 330 * 60_000).toISOString().slice(11, 16)}.`);
  lines.push(
    `Hours: ${clean(shop.hours, 60) || "not set"}${shop.hoursSun ? `; Sunday ${clean(shop.hoursSun, 40)}` : ""}. Open for orders now: ${shop.open ? "yes" : "no"}.${
      Array.isArray(shop.holidays) && shop.holidays.length ? ` Holidays: ${(shop.holidays as string[]).slice(0, 6).join(", ")}.` : ""
    }`
  );
  lines.push(
    `Plan: ${clean(shop.plan, 10) || "FREE"}. UPI ID set: ${shop.upi ? "yes" : "no"}. Payments confirmed automatically through the shop's own Cashfree: ${shop.autoConfirm ? "on" : "off"}. Pay at the counter: ${clean(shop.counterPay, 8) || "all"}. Delivery: ${shop.delivery ? `yes, fee ${inr(Number(shop.deliveryFee ?? 0))}` : "no"}. Usual preparation time: ${Number(shop.prepMinutes ?? 0) || "not set"} minutes.`
  );

  const sectionName = new Map(sections.map((s) => [s.id, s.name]));
  if (items.length) {
    const menu = items.map(({ data: i }) => {
      const flags = [i.available === false ? "sold out" : null, typeof i.stock === "number" ? `${i.stock} left` : null].filter(Boolean).join(", ");
      return `${clean(i.name, 50)} ${inr(Number(i.price ?? 0))}${sectionName.get(String(i.categoryId)) ? ` [${clean(sectionName.get(String(i.categoryId)), 30)}]` : ""}${flags ? ` (${flags})` : ""}`;
    });
    lines.push(`Menu (${items.length} items): ${menu.join("; ")}.`);
  } else lines.push("Menu: no items added yet.");

  const t = todayRows.filter((r) => r.status !== "CANCELLED");
  const todayOrders = t.reduce((s, r) => s + r.n, 0);
  const todaySales = t.reduce((s, r) => s + Number(r.money), 0);
  const waiting = t.filter((r) => r.status === "NEW").reduce((s, r) => s + r.n, 0);
  const unpaid = t.filter((r) => r.pay !== "COMPLETED").reduce((s, r) => s + r.n, 0);
  lines.push(`Today so far: ${todayOrders} orders, ${inr(todaySales)}; ${waiting} waiting to be accepted; ${unpaid} not yet paid.`);

  const past = days.filter((d) => d.day < today);
  const counted = days.reduce((s, d) => s + d.orders, 0);
  if (past.length) {
    lines.push(`Last ${past.length} days with orders (day, weekday, orders, sales, cancelled): ${past.map((d) => `${d.day} ${WEEKDAYS[weekdayOf(d.day)].slice(0, 3)} ${d.orders} ${inr(Number(d.sales))} ${d.cancelled}`).join("; ")}.`);
    const week = past.filter((d) => d.day >= istDay(now - 7 * DAY_MS));
    const before = past.filter((d) => d.day < istDay(now - 7 * DAY_MS) && d.day >= istDay(now - 14 * DAY_MS));
    const sum = (xs: DayRow[], k: "orders" | "sales") => xs.reduce((s, d) => s + Number(d[k]), 0);
    lines.push(
      `Last 7 days: ${sum(week, "orders")} orders, ${inr(sum(week, "sales"))}. The 7 days before: ${before.length ? `${sum(before, "orders")} orders, ${inr(sum(before, "sales"))}` : "no orders recorded"}.`
    );
    const tomorrow = istDay(now + DAY_MS);
    const same = past.filter((d) => weekdayOf(d.day) === weekdayOf(tomorrow)).map((d) => d.orders);
    if (same.length >= 2) lines.push(`Tomorrow is ${WEEKDAYS[weekdayOf(tomorrow)]}. Earlier ${WEEKDAYS[weekdayOf(tomorrow)]}s had ${same.join(", ")} orders (low ${Math.min(...same)}, high ${Math.max(...same)}).`);
    else lines.push(`Tomorrow is ${WEEKDAYS[weekdayOf(tomorrow)]}. Not enough earlier ${WEEKDAYS[weekdayOf(tomorrow)]}s for a same-day forecast; use all days with care.`);
  } else lines.push("Earlier days: no orders before today in the last 28 days, so there is no history for forecasts yet.");

  if (soldOut.length) lines.push(`Sold out early (day, item, time): ${soldOut.slice(-7).join("; ")}.`);
  if (byHour.some(Boolean)) lines.push(`Orders by hour of day, last 28 days (hour: orders): ${byHour.map((n, h) => (n ? `${h}:${n}` : null)).filter(Boolean).join(", ")}.`);
  const tops = new Map<string, number>();
  for (const st of stats) if (kept.has(st.day) && st.data.topItem) tops.set(clean(st.data.topItem, 40), (tops.get(clean(st.data.topItem, 40)) ?? 0) + 1);
  if (tops.size) lines.push(`Top item of the day, from daily totals: ${[...tops].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} on ${n} of ${kept.size} days`).join("; ")}.`);
  if (top.length) lines.push(`What sells in orders with item details, last 28 days (item, quantity, money, orders it was in): ${top.map((r) => `${clean(r.name, 40)} ${r.qty} ${inr(Number(r.money))} ${r.orders}`).join("; ")}.`);
  lines.push(`Customers: ${customers[0]?.total ?? 0} in all, ${customers[0]?.fresh ?? 0} new in the last 28 days.`);
  const people = new People();
  if (away.length) {
    lines.push(
      `Regulars not seen for over a week (customer, orders, last order, agreed to offers): ${away
        .map(({ data: c }) => `${clean(c.name, 40) ? people.tag(clean(c.name, 40)) : "[unnamed]"} ${Number(c.orders)} ${istDay(Number(c.lastAt))} ${c.offers ? "yes" : "no"}`)
        .join("; ")}.`
    );
  } else lines.push("Regulars not seen for over a week: none.");
  if (pay.length) lines.push(`Payments received, last 7 days: ${pay.map((p) => `${p.method}${p.via === "gateway" ? " (verified by Cashfree)" : ""} ${p.n} for ${inr(Number(p.money))}`).join("; ")}.`);
  if (cancels.length) lines.push(`Cancelled orders, last 28 days, by reason: ${cancels.map((c) => `${clean(c.reason, 60)} ${c.n}`).join("; ")}.`);
  if (ratings[0]?.n) lines.push(`Ratings, last 28 days: ${ratings[0].n}, average ${Number(ratings[0].avg).toFixed(1)} of 5, ${ratings[0].low} of 2 stars or less.`);
  // The same words the shop page and checkout use, and only offers customers can use today.
  const usable = offers
    .map(({ data: o }) => {
      const day = (v: unknown) => (typeof v === "string" && DAY_PATTERN.test(v) ? v : undefined);
      const offer = { active: true, percent: Number(o.percent) || 0, rupees: Number(o.rupees) || undefined, minOrder: Number(o.minOrder) || 0, starts: day(o.starts), ends: day(o.ends), perCustomer: Number(o.perCustomer) || 0 };
      return { code: clean(o.code, 20), uses: Number(o.uses ?? 0), offer };
    })
    .filter((o) => offerState(o.offer, today) === "on");
  if (usable.length) lines.push(`Offers customers can use today: ${usable.map((o) => `${o.code} ${offerWords(o.offer, today)}, used ${o.uses} times`).join("; ")}.`);

  return { name: clean(shop.name), kind, text: lines.join("\n"), orders: counted, people };
}
