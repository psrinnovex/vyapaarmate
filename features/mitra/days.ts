import { istDay, istHour, type DayStat, type Order, type Payment, type World } from "../sync/model";

/**
 * One definition of a day's numbers, for every place that shows them: the device works out today
 * (and any day it has the orders for) with dayOf; the server works out earlier days with the same
 * rules in SQL (server/sync/history.ts, checked against dayOf in server/sync/history.test.ts).
 */

/** The shop's own sale on an order: its total less VyapaarMate's handling fee, which is not the shop's. */
export const saleOf = (o: Pick<Order, "total" | "platformFee">) => o.total - (o.platformFee ?? 0);

/** A day's numbers from its orders (by when they were placed) and payments (by when they were received). */
export function dayOf(shopId: string, day: string, orders: Order[], payments: Payment[]): DayStat {
  const hours = Array.from({ length: 24 }, () => 0);
  const items = new Map<string, [string, number, number]>();
  const known = new Set<string>();
  let walkIns = 0;
  const stat: Required<Omit<DayStat, "soldOutAt" | "topItem" | "items" | "paid">> = {
    shopId,
    day,
    orders: 0,
    sales: 0,
    hours,
    cancelled: 0,
    cancelledSales: 0,
    customers: 0,
    discount: 0,
    offerOrders: 0,
    rated: 0,
    stars: 0
  };
  for (const o of orders) {
    if (o.shopId !== shopId || istDay(o.createdAt) !== day) continue;
    if (o.rating) {
      stat.rated += 1;
      stat.stars += o.rating.stars;
    }
    if (o.status === "CANCELLED") {
      stat.cancelled += 1;
      stat.cancelledSales += saleOf(o);
      continue;
    }
    stat.orders += 1;
    stat.sales += saleOf(o);
    hours[istHour(o.createdAt)] += 1;
    stat.discount += o.discount;
    if (o.offerCode) stat.offerOrders += 1;
    if (o.customerId) known.add(o.customerId);
    else walkIns += 1;
    for (const l of o.lines) {
      const it = items.get(l.name) ?? [l.name, 0, 0];
      it[1] += l.qty;
      it[2] += l.qty * l.price;
      items.set(l.name, it);
    }
  }
  stat.customers = known.size + walkIns;
  const paid: DayStat["paid"] = {};
  for (const p of payments) {
    if (p.shopId !== shopId || p.status !== "COMPLETED" || istDay(p.at) !== day) continue;
    paid[p.method] = (paid[p.method] ?? 0) + p.amount;
  }
  const sold = [...items.values()].sort((a, b) => b[2] - a[2] || b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const top = [...sold].sort((a, b) => b[1] - a[1] || b[2] - a[2])[0];
  return { ...stat, topItem: top?.[0] ?? "", soldOutAt: null, items: sold, paid };
}

/** A day's numbers as Mitra sees them: today from the device's orders, earlier days from the server's totals, else from orders. */
export function dayFor(world: World, shopId: string, day: string, now: number): DayStat {
  const today = istDay(now);
  if (day < today) {
    const kept = world.history.find((d) => d.shopId === shopId && d.day === day);
    if (kept) return kept;
  }
  return dayOf(shopId, day, Object.values(world.orders), Object.values(world.payments));
}

/** Stored days (older ones, and sample shops') under the days worked out from orders, which win; a stored sell-out time is kept. */
export function mergeHistory(stored: DayStat[], computed: DayStat[]): DayStat[] {
  const key = (d: DayStat) => `${d.shopId}/${d.day}`;
  const out = new Map(stored.map((d) => [key(d), d]));
  for (const d of computed) out.set(key(d), { ...d, soldOutAt: out.get(key(d))?.soldOutAt ?? d.soldOutAt });
  return [...out.values()].sort((a, b) => (a.shopId === b.shopId ? (a.day < b.day ? -1 : 1) : a.shopId < b.shopId ? -1 : 1));
}
