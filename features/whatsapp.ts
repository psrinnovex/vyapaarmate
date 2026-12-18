import { phonePattern, type Message, type World } from "./sync/model";

/**
 * WhatsApp from the shop's own phone. An update VyapaarMate could not send by itself (WhatsApp not
 * set up yet, or Meta refused it) waits here: the link opens WhatsApp with the message written, to
 * the customer who agreed to updates, and the shop presses send. Nothing goes to an outside service
 * until the owner does.
 */

const DAY_MS = 86_400_000;
/** How long a not-sent update is worth sending by hand: after a day it is old news. */
export const BY_HAND_MS = DAY_MS;

/** wa.me with the message written, to an Indian mobile number; null without one. */
export function waLink(phone: string, text: string): string | null {
  const digits = String(phone ?? "").replace(/\D/g, "").slice(-10);
  return phonePattern.test(digits) ? `https://wa.me/91${digits}?text=${encodeURIComponent(text)}` : null;
}

/** wa.me with the message written and no number: the owner picks chats, groups or their status. */
export function waShare(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export interface ByHand {
  message: Message;
  name: string;
  link: string;
}

/** The shop's updates that did not go in the last day, with a link to send each, newest first. */
export function toSendByHand(world: World, shopId: string, now: number): ByHand[] {
  const list: ByHand[] = [];
  for (const message of Object.values(world.messages)) {
    if (message.shopId !== shopId || message.status !== "FAILED" || now - message.at > BY_HAND_MS) continue;
    const customer = world.customers[message.customerId];
    // An offer goes by hand only to a customer who still agrees to offers.
    if ((message.kind === "offer" || message.kind === "reminder") && !customer?.offers) continue;
    const link = customer ? waLink(customer.phone, message.text) : null;
    if (customer && link) list.push({ message, name: customer.name, link });
  }
  return list.sort((a, b) => b.message.at - a.message.at);
}

/** The shop's WhatsApp updates in the last 30 days: gone (sent or delivered), not sent, still going. */
export function whatsAppCounts(world: World, shopId: string, now: number) {
  const counts = { sent: 0, notSent: 0, sending: 0 };
  for (const m of Object.values(world.messages)) {
    // Replies came in, and cancelled ones were never meant to go.
    if (m.shopId !== shopId || now - m.at > 30 * DAY_MS || m.kind === "reply" || m.status === "CANCELLED") continue;
    if (m.status === "FAILED") counts.notSent += 1;
    else if (m.status === "QUEUED") counts.sending += 1;
    else counts.sent += 1;
  }
  return counts;
}
