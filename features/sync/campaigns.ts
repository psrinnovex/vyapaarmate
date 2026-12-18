import type { Customer, Message, World } from "./model";

/**
 * WhatsApp campaigns (offers to a business's customers), shared by the website, the phone apps and
 * the server. A campaign is the group of offer messages that share a campaignId, so it syncs live
 * like any message, and each message carries how far it got (sent, delivered, read).
 *
 * The rules that keep it legal: only customers who ticked "Send me offers" get one; a STOP reply
 * ends them; nothing goes between 9 pm and 7 am Kolkata time.
 */

export type CampaignAudience = "everyone" | "regulars" | "away";

const DAY = 86_400_000;
const IST = 330 * 60_000;
/** Offers go between these hours, Kolkata time. */
export const SEND_FROM_HOUR = 7;
export const SEND_UNTIL_HOUR = 21;
/** The most customers one campaign may go to. */
export const CAMPAIGN_MAX = 1_000;

/** This shop's customers who agreed to offers, narrowed to the chosen group. */
export function campaignAudience(world: World, shopId: string, audience: CampaignAudience, now: number): Customer[] {
  const agreed = Object.values(world.customers).filter((c) => c.shopId === shopId && c.offers);
  if (audience === "regulars") return agreed.filter((c) => c.orders >= 5);
  if (audience === "away") return agreed.filter((c) => now - c.lastAt > 21 * DAY);
  return agreed;
}

const hourIn = (at: number) => new Date(at + IST).getUTCHours();

/** Between 9 pm and 7 am in Kolkata, when no offer goes out. */
export function quietHours(at: number) {
  const hour = hourIn(at);
  return hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR;
}

/** When a message may go: now, or 7 am Kolkata time if it is night. */
export function nextSendWindow(at: number) {
  if (!quietHours(at)) return at;
  const local = new Date(at + IST);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - IST;
  const seven = day + SEND_FROM_HOUR * 3_600_000;
  return hourIn(at) < SEND_FROM_HOUR ? seven : seven + DAY;
}

const STOP = new Set(["stop", "stop offers", "stop all", "unsubscribe", "stop messages", "रोकें", "रोको", "बंद", "बंद करो", "band", "band karo"]);
const START = new Set(["start", "start offers", "subscribe"]);

/** A customer's reply that stops or restarts offers; anything else is a message for the shop. */
export function stopWord(text: string): "stop" | "start" | null {
  const said = text.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!]+$/, "");
  if (STOP.has(said)) return "stop";
  if (START.has(said)) return "start";
  return null;
}

export interface CampaignSummary {
  id: string;
  name: string;
  text: string;
  /** When it goes (or went). */
  at: number;
  status: "scheduled" | "sending" | "sent" | "cancelled";
  count: number;
  /** Reached WhatsApp. */
  sent: number;
  delivered: number;
  read: number;
  failed: number;
  /** Not sent: cancelled, or the customer stopped offers first. */
  stopped: number;
  /** Customers who wrote back on WhatsApp. */
  replies: number;
}

/** This business's campaigns, the latest first. */
export function campaignsOf(world: World, shopId: string, now: number): CampaignSummary[] {
  const groups = new Map<string, Message[]>();
  const replies = new Map<string, number>();
  for (const m of Object.values(world.messages)) {
    if (m.shopId !== shopId || !m.campaignId) continue;
    if (m.kind === "reply") {
      replies.set(m.campaignId, (replies.get(m.campaignId) ?? 0) + 1);
      continue;
    }
    const list = groups.get(m.campaignId) ?? [];
    list.push(m);
    groups.set(m.campaignId, list);
  }
  const out: CampaignSummary[] = [];
  for (const [id, list] of groups) {
    const first = list[0];
    const count = (...statuses: Message["status"][]) => list.filter((m) => statuses.includes(m.status)).length;
    const queued = list.filter((m) => m.status === "QUEUED");
    const at = first.sendAt ?? Math.min(...list.map((m) => m.at));
    const status: CampaignSummary["status"] =
      count("CANCELLED") === list.length ? "cancelled" : queued.some((m) => (m.sendAt ?? 0) > now) ? "scheduled" : queued.length ? "sending" : "sent";
    out.push({
      id,
      name: first.campaignName ?? "Campaign",
      text: first.text,
      at,
      status,
      count: list.length,
      sent: count("SENT", "DELIVERED", "READ"),
      delivered: count("DELIVERED", "READ"),
      read: count("READ"),
      failed: count("FAILED"),
      stopped: count("CANCELLED"),
      replies: replies.get(id) ?? 0
    });
  }
  return out.sort((a, b) => b.at - a.at);
}

/**
 * The offer template's fixed words around the business's own (docs/whatsapp.md), for previews: the
 * message a customer gets reads intro, the words, then the footer.
 */
export const offerIntro = (shopName: string) => `Hello, ${shopName} has an offer for you.`;
export const OFFER_FOOTER = "Reply STOP to stop offers from this shop.";

/** A day ("2026-12-19") and a time ("07:30") in Kolkata, as a timestamp. */
export const kolkataTime = (day: string, time: string) => Date.parse(`${day}T${time}:00+05:30`);

const monthIn = (at: number) => new Date(at + IST).toISOString().slice(0, 7);

/** Offers and reminders that reached WhatsApp this month (Kolkata), for the campaigns page. */
export function offersSentThisMonth(world: World, shopId: string, now: number) {
  const month = monthIn(now);
  return Object.values(world.messages).filter(
    (m) => m.shopId === shopId && (m.kind === "offer" || m.kind === "reminder") && (m.status === "SENT" || m.status === "DELIVERED" || m.status === "READ") && monthIn(m.at) === month
  ).length;
}

/** What customers wrote back on WhatsApp, the latest first. */
export function latestReplies(world: World, shopId: string, limit = 10) {
  return Object.values(world.messages)
    .filter((m) => m.shopId === shopId && m.kind === "reply")
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
    .map((m) => ({ ...m, name: world.customers[m.customerId]?.name ?? "A customer" }));
}
