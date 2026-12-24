/**
 * Getting a business ready for a festival (its card on the counter, website and app): whether it is
 * open that day, an offer for it and a WhatsApp message about it. What is done already is read from
 * the shop's own holidays, offers and campaigns, so nothing is kept twice.
 */

import { festivalCode, festivalDate, festivalMessage, type Festival } from "./festivals";
import { dayHours } from "./hours";
import { campaignAudience, campaignsOf } from "./sync/campaigns";
import { closedOn, istDay, shopLimits, type Shop, type World } from "./sync/model";

const DAY = 86_400_000;

export interface FestivalPrep {
  /** The hours customers see for that day; "" when it is closed. */
  hours: string;
  /** Closed because the owner marked the day, or because it closes every Sunday. */
  closed: "holiday" | "sunday" | null;
  /** The code of an offer that covers the day, "" for none yet; null when the plan has no offers, or for a clinic. */
  offer: string | null;
  /** Its WhatsApp message: how many customers agreed to offers, and whether one went or is planned. Null as above. */
  message: { agreed: number; done: "sent" | "scheduled" | null } | null;
}

export function festivalPrep(world: World, shop: Shop, festival: Festival, now: number): FestivalPrep {
  const day = festivalDate(festival.day);
  const limits = shopLimits(shop);
  // A clinic's care isn't sold with festival discounts.
  const sells = shop.kind !== "clinic";
  const code = festivalCode(festival);
  const offer = Object.values(world.offers).find((o) => o.shopId === shop.id && o.active && (o.starts && o.ends ? o.starts <= day && day <= o.ends : o.code === code));
  const campaign = campaignsOf(world, shop.id, now).find((c) => c.name === festival.name && c.status !== "cancelled" && Math.abs(c.at - festival.day) < 30 * DAY);
  return {
    hours: dayHours(shop, festival.day),
    closed: shop.holidays?.includes(day) ? "holiday" : closedOn(shop, festival.day) ? "sunday" : null,
    offer: sells && limits.offers ? (offer?.code ?? "") : null,
    message: sells && limits.campaigns ? { agreed: campaignAudience(world, shop.id, "everyone", now).length, done: campaign ? (campaign.status === "scheduled" ? "scheduled" : "sent") : null } : null
  };
}

/** The shop's holidays with the festival day added, or taken off. */
export function withHoliday(shop: Pick<Shop, "holidays">, festival: Pick<Festival, "day">, closed: boolean) {
  const day = festivalDate(festival.day);
  const rest = (shop.holidays ?? []).filter((d) => d !== day);
  return closed ? [...rest, day].sort() : rest;
}

/** What the New offer form starts from: the festival's code, from today to the day. */
export const offerStart = (festival: Festival, now: number) => ({ code: festivalCode(festival), discount: "10", starts: istDay(now), ends: festivalDate(festival.day) });

/** What the New campaign form starts from: two days before the festival, or as soon as it can go. */
export function messageStart(festival: Festival, now: number, code: string) {
  const at = Math.min(festival.day, Math.max(now + DAY, festival.day - 2 * DAY));
  return { name: festival.name, words: `${festivalMessage(festival)}${code ? ` Use code ${code} at checkout.` : ""}`, day: istDay(at), time: "10:00" };
}
