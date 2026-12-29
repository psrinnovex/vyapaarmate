import type { DayStat, PayMethod } from "@/features/sync/model";
import { DAY_MS } from "@/features/mitra/engine";

/**
 * Each earlier day's numbers for a business, worked out in the database from its orders and
 * payments, with the same rules as features/mitra/days.ts dayOf (history.test.ts checks they
 * agree). Sent with the snapshot as world.history, so Mitra and reports answer for last week or
 * last month exactly although the device only keeps two weeks of orders. Today is left out: the
 * device has today's orders live.
 */

/**
 * Days back covered: "last month" and the month before it, which its sales are compared with,
 * whole on any day (31 December reaches back to 1 October, 91 days). history.test.ts checks it.
 */
export const HISTORY_DAYS = 92;

interface Db {
  query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
}

const IST = "to_timestamp(%s / 1000.0) AT TIME ZONE 'Asia/Kolkata'";
const dayOfMs = (col: string) => `to_char(${IST.replace("%s", col)}, 'YYYY-MM-DD')`;
const hourOfMs = (col: string) => `extract(hour FROM ${IST.replace("%s", col)})::int`;
const n = (v: unknown) => Number(v ?? 0);

/** Midnight in India at the start of `day` (YYYY-MM-DD). */
const istMidnight = (day: string) => Date.parse(`${day}T00:00:00+05:30`);

export async function dayTotals(db: Db, shopIds: string[], now: number): Promise<DayStat[]> {
  if (!shopIds.length) return [];
  const todayStart = istMidnight(new Date(now + 330 * 60_000).toISOString().slice(0, 10));
  const from = todayStart - HISTORY_DAYS * DAY_MS;
  const orders = `SELECT shop_id, data, ${dayOfMs("(data->>'createdAt')::bigint")} AS day, data->>'status' = 'CANCELLED' AS gone,
      (data->>'total')::bigint - coalesce((data->>'platformFee')::bigint, 0) AS sale
    FROM vm.row WHERE tbl = 'orders' AND shop_id = ANY($1::text[]) AND (data->>'createdAt')::bigint >= $2 AND (data->>'createdAt')::bigint < $3`;
  const args = [shopIds, from, todayStart];
  // One after another: they share the snapshot's one connection, which runs a query at a time.
  const days = await db.query(
    `WITH o AS (${orders}) SELECT shop_id, day,
       count(*) FILTER (WHERE NOT gone) AS orders,
       coalesce(sum(sale) FILTER (WHERE NOT gone), 0) AS sales,
       count(*) FILTER (WHERE gone) AS cancelled,
       coalesce(sum(sale) FILTER (WHERE gone), 0) AS cancelled_sales,
       count(DISTINCT nullif(data->>'customerId', '')) FILTER (WHERE NOT gone) + count(*) FILTER (WHERE NOT gone AND coalesce(data->>'customerId', '') = '') AS customers,
       coalesce(sum((data->>'discount')::bigint) FILTER (WHERE NOT gone), 0) AS discount,
       count(*) FILTER (WHERE NOT gone AND coalesce(data->>'offerCode', '') <> '') AS offer_orders,
       count(*) FILTER (WHERE jsonb_typeof(data->'rating') = 'object') AS rated,
       coalesce(sum((data->'rating'->>'stars')::int) FILTER (WHERE jsonb_typeof(data->'rating') = 'object'), 0) AS stars
     FROM o GROUP BY 1, 2`,
    args
  );
  const hours = await db.query(`WITH o AS (${orders}) SELECT shop_id, day, ${hourOfMs("(data->>'createdAt')::bigint")} AS hour, count(*) AS n FROM o WHERE NOT gone GROUP BY 1, 2, 3`, args);
  const lines = await db.query(
    `WITH o AS (${orders}) SELECT shop_id, day, l->>'name' AS name, sum((l->>'qty')::int) AS qty, sum((l->>'qty')::int * (l->>'price')::bigint) AS money
     FROM o, jsonb_array_elements(o.data->'lines') l WHERE NOT gone GROUP BY 1, 2, 3`,
    args
  );
  const pays = await db.query(
    `SELECT shop_id, ${dayOfMs("(data->>'at')::bigint")} AS day, data->>'method' AS method, sum((data->>'amount')::bigint) AS money
     FROM vm.row WHERE tbl = 'payments' AND shop_id = ANY($1::text[]) AND (data->>'at')::bigint >= $2 AND (data->>'at')::bigint < $3 AND data->>'status' = 'COMPLETED'
     GROUP BY 1, 2, 3`,
    args
  );

  const out = new Map<string, DayStat>();
  const at = (shopId: string, day: string) => {
    const key = `${shopId}/${day}`;
    let d = out.get(key);
    if (!d) {
      d = {
        shopId,
        day,
        orders: 0,
        sales: 0,
        hours: Array.from({ length: 24 }, () => 0),
        cancelled: 0,
        cancelledSales: 0,
        customers: 0,
        discount: 0,
        offerOrders: 0,
        rated: 0,
        stars: 0,
        topItem: "",
        soldOutAt: null,
        items: [],
        paid: {}
      };
      out.set(key, d);
    }
    return d;
  };
  for (const r of days.rows) {
    const d = at(String(r.shop_id), String(r.day));
    Object.assign(d, {
      orders: n(r.orders),
      sales: n(r.sales),
      cancelled: n(r.cancelled),
      cancelledSales: n(r.cancelled_sales),
      customers: n(r.customers),
      discount: n(r.discount),
      offerOrders: n(r.offer_orders),
      rated: n(r.rated),
      stars: n(r.stars)
    });
  }
  for (const r of hours.rows) at(String(r.shop_id), String(r.day)).hours[n(r.hour)] = n(r.n);
  for (const r of lines.rows) at(String(r.shop_id), String(r.day)).items!.push([String(r.name), n(r.qty), n(r.money)]);
  for (const r of pays.rows) {
    const d = at(String(r.shop_id), String(r.day));
    d.paid![String(r.method) as PayMethod] = n(r.money);
  }
  for (const d of out.values()) {
    // As dayOf: money first; the top item is the one sold most.
    d.items!.sort((a, b) => b[2] - a[2] || b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    d.topItem = [...d.items!].sort((a, b) => b[1] - a[1] || b[2] - a[2])[0]?.[0] ?? "";
  }
  return [...out.values()];
}
