import { isService, type World } from "../sync/model";
import { inr } from "../sync/format";
import { awayRegulars, MESSAGE_PAISE, pastDays, trackedItem } from "../mitra/engine";
import { lower, plural } from "../mitra/words";

/**
 * The owner's tips (B38) on the website and the phone: each one only when the business's own
 * records show its reason, and its "why" says exactly what they show.
 */
export type TipLink = { to: "menu" } | { to: "customers" } | { to: "campaign" };
export interface Tip {
  id: string;
  title: string;
  why: string;
  label: string;
  link: TipLink;
}

export function buildTips(world: World, shopId: string, now: number): Tip[] {
  const shop = world.shops[shopId];
  if (!shop) return [];
  const tips: Tip[] = [];
  const scope = { world, shopId, now };
  const days = pastDays(scope);
  const soldOut = days.filter((d) => d.soldOutAt);
  const tracked = trackedItem(world, shopId);
  if (tracked && soldOut.length)
    tips.push({
      id: "stock",
      title: `Make 10 more ${lower(tracked.name)} on busy days`,
      why: `Why: It sold out by ${soldOut[soldOut.length - 1].soldOutAt} on ${soldOut.length} of the last ${plural(days.length, "day")} with orders`,
      label: "Raise stock",
      link: { to: "menu" }
    });
  if (!isService(shop.kind)) {
    const quiet = Object.values(world.customers).filter((c) => c.shopId === shopId && !c.updates).length;
    if (quiet)
      tips.push({
        id: "ready",
        title: quiet === 1 ? "1 customer doesn't get Ready messages" : `${quiet} customers don't get Ready messages`,
        why: "Why: They didn't choose WhatsApp updates when they ordered, so nobody tells them their order is ready",
        label: "See customers",
        link: { to: "customers" }
      });
  }
  const away = awayRegulars(scope).agreed.length;
  if (away)
    tips.push({
      id: "remind",
      title: `Remind ${plural(away, "regular")} you haven't seen in a week`,
      why: `Why: They agreed to offers. About ${inr(away * MESSAGE_PAISE)} + GST in WhatsApp costs`,
      label: "Write a message",
      link: { to: "campaign" }
    });
  return tips;
}
