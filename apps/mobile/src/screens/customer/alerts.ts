import { inr, plural, time } from "@shared/sync/format";
import { isService, type Order, type World } from "@shared/sync/model";
import type { ClayName } from "@/ui";
import { aheadOf, dayMonth, istDayOf, orderKey } from "./data";

export interface Alert {
  id: string;
  at: number;
  title: string;
  sub: string;
  clay: ClayName;
  /** Where a tap goes: the order's key (track or booking), or nothing. */
  key: string | null;
  service: boolean;
  offer: boolean;
  /** Bold until it is old news. */
  fresh: boolean;
}

/**
 * CA09 Notifications: what happened to this customer's own orders and bookings (accepted, ready,
 * paid, refunded, cancelled), their place in a clinic queue, bookings coming up, and offers from
 * shops they said yes to. Newest first.
 */
export function alertsFor(world: World, orders: Order[], now: number): Alert[] {
  const out: Alert[] = [];
  const mine = new Set(orders.map((o) => o.id));
  const customers = new Set(orders.map((o) => o.customerId));
  for (const order of orders) {
    const shop = world.shops[order.shopId];
    if (!shop) continue;
    const service = isService(shop.kind);
    const word = service ? "Booking" : "Order";
    const base = { key: orderKey(order), service, offer: false };
    for (const step of order.steps) {
      if (step.status === "ACCEPTED")
        out.push({
          ...base,
          id: `${order.id}-a`,
          at: step.at,
          title: service ? `Booking #${order.token} confirmed` : `Order #${order.token} accepted`,
          sub: `${shop.name}, ${time(step.at)}`,
          clay: "check_mark_button",
          fresh: false,
        });
      if (step.status === "READY" && !service)
        out.push({
          ...base,
          id: `${order.id}-r`,
          at: step.at,
          title: `Order #${order.token} is ready`,
          sub: `${shop.name}, show token ${order.token}, ${time(step.at)}`,
          clay: "bellhop_bell",
          fresh: order.status === "READY",
        });
      if (step.status === "CANCELLED")
        out.push({
          ...base,
          id: `${order.id}-c`,
          at: step.at,
          title: `${word} #${order.token} cancelled`,
          sub: `${shop.name}${order.cancelReason ? `, ${order.cancelReason.replace(/^Cancelled by (the )?customer: /, "")}` : ""}, ${time(step.at)}`,
          clay: "cross_mark",
          fresh: false,
        });
    }
    if (order.status !== "CANCELLED" && order.status !== "DELIVERED" && service && !order.slot && istDayOf(order.createdAt) === istDayOf(now)) {
      const ahead = aheadOf(world, order, now);
      out.push({
        ...base,
        id: `${order.id}-q`,
        at: now,
        title: ahead ? `${plural(ahead, "person", "people")} ahead of you` : order.status === "PREPARING" ? "It's your turn" : "You're next",
        sub: `${shop.name}, token ${order.token}, ${time(now)}`,
        clay: "ticket",
        fresh: true,
      });
    }
    if (order.slot && order.slot > now && order.slot - now < 2 * 86_400_000 && (order.status === "NEW" || order.status === "ACCEPTED")) {
      const tomorrow = istDayOf(order.slot) !== istDayOf(now);
      out.push({
        ...base,
        id: `${order.id}-b`,
        at: Math.max(order.createdAt, order.slot - 86_400_000),
        title: "Booking reminder",
        sub: `${shop.name}, ${tomorrow ? "tomorrow" : "today"} ${time(order.slot)}, ${dayMonth(order.slot)}`,
        clay: "alarm_clock",
        fresh: false,
      });
    }
  }
  for (const p of Object.values(world.payments)) {
    if (!mine.has(p.orderId)) continue;
    const order = world.orders[p.orderId];
    const shop = world.shops[p.shopId];
    if (!order || !shop) continue;
    const base = { key: orderKey(order), service: isService(shop.kind), offer: false, fresh: false };
    if (p.status === "COMPLETED") out.push({ ...base, id: `${p.id}-p`, at: p.at, title: "Payment confirmed by the shop", sub: `${shop.name}, ${inr(p.amount)}, ${time(p.at)}`, clay: "money_with_wings" });
    if (p.status === "REFUNDED") out.push({ ...base, id: `${p.id}-f`, at: order.updatedAt, title: "Refund sent", sub: `${shop.name} returned ${inr(p.amount)} to your UPI, ${dayMonth(order.updatedAt)}`, clay: "coin" });
  }
  for (const m of Object.values(world.messages)) {
    if (m.kind !== "offer" || !customers.has(m.customerId)) continue;
    const shop = world.shops[m.shopId];
    if (!shop) continue;
    out.push({
      id: m.id,
      at: m.at,
      title: `Offer from ${shop.name}`,
      sub: `${m.text.startsWith(`${shop.name}: `) ? m.text.slice(shop.name.length + 2) : m.text}, ${dayMonth(m.at)}`,
      clay: "ticket",
      key: null,
      service: false,
      offer: true,
      fresh: false,
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, 60);
}

/** Today's and earlier ones, for the two sections. */
export function splitAlerts(alerts: Alert[], now: number) {
  const today = istDayOf(now);
  return { today: alerts.filter((a) => istDayOf(a.at) === today), earlier: alerts.filter((a) => istDayOf(a.at) !== today) };
}
