import { date, time } from "@shared/sync/format";
import { cleanPhone, isService, istDay, phonePattern, type Order, type Shop, type ShopKind, type Ticket, type World } from "@shared/sync/model";
import type { ChipTone } from "@/ui";
import { isActive, linesText, stepWord } from "./words";

/**
 * Pure lookups and words for the customer's account screens (C18 to C30), as the website's
 * screens/shop/parts/{account,auth,data}.ts have them.
 */

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** C18, C19: what is wrong with a typed mobile number, if anything. */
export function phoneError(value: string) {
  const p = cleanPhone(value);
  if (!p) return "Enter your mobile number";
  if (p.length !== 10) return "Enter a 10-digit Indian mobile number";
  if (!phonePattern.test(p)) return "Indian mobile numbers start with 6, 7, 8 or 9";
  return null;
}

/** "98490 12345" while typing; digits only, at most 10. */
/** An email for a sign-in code (phone codes are off until WhatsApp is set up). */
export function emailError(value: string) {
  const v = value.trim();
  if (!v) return "Enter your email";
  if (!emailPattern.test(v)) return "That doesn't look like an email address";
  return null;
}

export function formatPhoneInput(value: string) {
  const digits = value.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, "").slice(0, 10);
  return digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
}

/** C20b: the four-bar strength meter under a new password. */
export function passwordStrength(p: string): { score: number; word: string } {
  if (p.length < 10) return { score: p.length ? 1 : 0, word: p.length ? "Too short." : "" };
  let score = 2;
  if (p.length >= 14 || /\s/.test(p)) score++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p) && /[\d\W]/.test(p)) score++;
  return { score, word: score >= 4 ? "Strong." : score === 3 ? "Good." : "Fair." };
}

export const kindShort: Record<ShopKind, string> = { tiffin: "Tiffins", kitchen: "Kitchen", bakery: "Bakery", kirana: "Kirana", salon: "Salon", clinic: "Clinic" };

const dayMonthFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const shortDayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });

/** "24 Nov" */
export const dayMonth = (at: number) => dayMonthFormat.format(at);
/** "Sat 28 Nov" */
export const shortDate = (at: number) => shortDayFormat.format(at).replace(",", "");
/** "Today", "Tomorrow" or "Sat 28 Nov", by the day in India. */
export function dayWord(at: number, now: number) {
  const day = istDay(at);
  if (day === istDay(now)) return "Today";
  if (day === istDay(now + 86_400_000)) return "Tomorrow";
  return shortDate(at);
}

/** Chip tone and words for an order's state in lists. */
export function statusChip(shop: Shop, order: Order): { tone: ChipTone; text: string } {
  if (order.status === "CANCELLED") return { tone: "bad", text: "Cancelled" };
  if (order.status === "DELIVERED") return { tone: "plain", text: stepWord(shop.kind, "DELIVERED", order.type) };
  if (order.status === "NEW") return { tone: "wait", text: isService(shop.kind) ? "Waiting to confirm" : "Waiting to accept" };
  return { tone: "ok", text: stepWord(shop.kind, order.status, order.type) };
}

/** C21 "Now": a confirmed booking shows its time instead of its state. */
export function nowChip(shop: Shop, order: Order, now: number): { tone: ChipTone; text: string } {
  if (isService(shop.kind) && order.slot && order.status !== "NEW") return { tone: "new", text: `${dayWord(order.slot, now)}, ${time(order.slot)}` };
  return statusChip(shop, order);
}

/** C21: this customer's orders and bookings, split into now and earlier (at most 20). */
export function splitOrders(orders: Order[]) {
  return { now: orders.filter(isActive), earlier: orders.filter((o) => !isActive(o)).slice(0, 20) };
}

/** C21 earlier row: "24 Nov, Idli (2) ×2, Medu vada (2) ×1" (", cancelled" when it was). */
export function earlierLine(order: Order) {
  return `${dayMonth(order.createdAt)}, ${linesText(order.lines, 2)}${order.status === "CANCELLED" ? ", cancelled" : ""}`;
}

// ---------- C22 bookings ----------

/** Clinic queue for today: who is being seen and who is waiting. */
export function queueOf(world: World, shopId: string, now: number) {
  const day = istDay(now);
  const today = Object.values(world.orders)
    .filter((o) => o.shopId === shopId && istDay(o.createdAt) === day && o.status !== "CANCELLED")
    .sort((a, b) => a.token - b.token);
  const waiting = today.filter((o) => o.status === "NEW" || o.status === "ACCEPTED");
  return { today, waiting };
}

/** How many people are before this queue token (being seen counts). */
export function aheadOf(world: World, order: Order, now: number) {
  return queueOf(world, order.shopId, now).today.filter((o) => o.token < order.token && (o.status === "NEW" || o.status === "ACCEPTED" || o.status === "PREPARING")).length;
}

export function bookingsOf(world: World, orders: Order[]) {
  const bookings = orders.filter((o) => world.shops[o.shopId] && isService(world.shops[o.shopId].kind));
  return {
    all: bookings,
    upcoming: bookings.filter(isActive).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)),
    past: bookings.filter((o) => !isActive(o)).slice(0, 20),
  };
}

/** "haircut and styling" */
export const servicesText = (order: Order) => order.lines.map((l) => l.name.toLowerCase()).join(", ");

// ---------- C23 saved shops ----------

const IST_OFFSET = 330 * 60_000;
const minutesOfDayIST = (at: number) => {
  const d = new Date(at + IST_OFFSET);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

function parseHours(hours: string): { from: number; to: number }[] {
  const toMin = (t: string) => {
    const m = t.trim().match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
    if (!m) return null;
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase() === "pm") h += 12;
    return h * 60 + Number(m[2] ?? 0);
  };
  return hours
    .split(",")
    .map((part) => part.split(/\s+to\s+/i))
    .map(([a, b]) => ({ from: toMin(a ?? ""), to: toMin(b ?? "") }))
    .filter((r): r is { from: number; to: number } => r.from !== null && r.to !== null);
}

function clock(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** "Open till 10:30 pm", or "Closed now" when the owner has paused orders. */
export function openLine(shop: Shop, now: number) {
  if (shop.status !== "APPROVED") return { open: false, text: "Not taking orders yet" };
  if (!shop.open) return { open: false, text: "Closed now" };
  const ranges = parseHours(shop.hours);
  const nowMin = minutesOfDayIST(now);
  const current = ranges.find((r) => nowMin >= r.from && nowMin < r.to) ?? ranges[ranges.length - 1];
  return { open: true, text: current ? `Open till ${clock(current.to)}` : "Open now" };
}

/** The saved shop card's line: open state, queue or prep time. */
export function shopLine(world: World, shop: Shop, now: number) {
  const open = openLine(shop, now);
  if (!open.open) return open.text;
  if (shop.kind === "clinic") return `Queue open, ${queueOf(world, shop.id, now).waiting.length} waiting`;
  if (shop.kind === "salon") return "Taking bookings";
  return `Open, ${shop.kind === "kirana" ? "packs" : "ready"} in ${shop.prepMinutes} min`;
}

/** The saved shop card's button. */
export const shopAction = (shop: Shop) => (shop.kind === "salon" ? "Book" : shop.kind === "clinic" ? "Join" : "Order");

// ---------- C26 privacy ----------

export interface ConsentChoice {
  updates?: boolean;
  offers?: boolean;
}

/** Shops this customer has ordered from (first order first), each with their consent switches. */
export function consentRows(world: World, orders: Order[], overrides: Record<string, ConsentChoice>) {
  const first = new Map<string, Order>();
  for (const o of [...orders].reverse()) if (!first.has(o.shopId)) first.set(o.shopId, o);
  return [...first.values()]
    .filter((o) => world.shops[o.shopId])
    .map((o) => {
      const shop = world.shops[o.shopId];
      const record = Object.values(world.customers).find((c) => c.shopId === shop.id && c.phone === o.phone);
      const updates = overrides[shop.id]?.updates ?? record?.updates ?? false;
      const offers = overrides[shop.id]?.offers ?? record?.offers ?? false;
      const label = shop.kind === "clinic" ? "Queue and booking updates" : shop.kind === "salon" ? "Booking updates on WhatsApp" : "Order updates on WhatsApp";
      return { shop, updates, offers, since: `Since ${date(record?.firstAt ?? o.createdAt)}`, label, hasOffers: shop.kind !== "clinic" };
    });
}

// ---------- C30 help ----------

/** A short ticket number the customer can quote ("T-20481"), the same on every device. */
export function ticketRef(id: string) {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `T-${10000 + (hash % 90000)}`;
}

export function ticketChip(ticket: Ticket): { tone: ChipTone; text: string } {
  if (ticket.status === "RESOLVED") return { tone: "ok", text: "Resolved" };
  if (ticket.status === "WAITING") return { tone: "new", text: "Answered" };
  return { tone: "wait", text: "Open" };
}

/** This customer's tickets (reports from their orders), newest first: by their phone, or by their account when they signed in by email. */
export function ticketsOf(world: World, me: { id?: string; phone: string | null } | null) {
  if (!me?.phone && !me?.id) return [];
  return Object.values(world.tickets)
    .filter((t) => (me.phone && t.phone === me.phone) || (me.id && t.account === me.id))
    .sort((a, b) => b.at - a.at);
}

export interface Faq {
  q: string;
  a: string;
  /** A website help article instead of an answer here. */
  href?: string;
}

export const FAQS: Faq[] = [
  { q: "My payment went but the order shows waiting", a: "", href: "/help/accept-an-order" },
  { q: "How refunds work", a: "If a shop cancels or can't take your order, it sends UPI money back to the same account. Banks usually show it within a day; at most it takes 5 working days." },
  { q: "I didn't get the code", a: "Wait 30 seconds and tap Send a new code. Check the number is right and that SMS from businesses isn't blocked on your phone." },
  { q: "Change or cancel a booking", a: "Open the booking from Your orders. You can change or cancel it free until two hours before. After that, call the shop." },
  { q: "Cancel an order", a: "You can cancel from the order's page until the shop accepts it. After that, call the shop." },
  { q: "Stop WhatsApp messages from a shop", a: "Go to Account, then Privacy and consent, and turn off updates or offers for that shop." },
];

export function searchFaqs(query: string) {
  const q = query.trim().toLowerCase();
  return FAQS.filter((f) => !q || f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q));
}

/** The support chat's demo answer: from the help list when a long word matches. */
export function supportAnswer(text: string) {
  const lower = text.toLowerCase();
  const match = FAQS.find((f) => f.a && f.q.toLowerCase().split(" ").some((w) => w.length > 4 && lower.includes(w)));
  return match ? `${match.a} (Demo: answers come from the help list; nobody reads this chat.)` : "Thanks. In the live app a person takes over from here. This is a demo, so nobody reads this chat.";
}

// ---------- C27 my data ----------

export interface DataExport {
  exportedAt: string;
  profile: { name: string; phone: string | null; email: string | null };
  consent: Record<string, ConsentChoice>;
  consentHistory: { shop: string; what: string; on: boolean; at: number }[];
  savedShops: string[];
  orders: { shop: string | undefined; token: number; status: string; lines: { name: string; qty: number; price: number }[]; total: number; paid: string; placedAt: string }[];
  tickets: { ref: string; subject: string; shop: string | undefined; status: string; at: string }[];
}

/** C27: the file "Request my data" makes (rupees, ISO times), as the website's. */
export function dataExport(
  world: World,
  account: { id?: string; name: string; phone: string | null; email: string | null },
  orders: Order[],
  local: { consent: Record<string, ConsentChoice>; consentLog: DataExport["consentHistory"]; saved: string[] },
  at: number
): DataExport {
  return {
    exportedAt: new Date(at).toISOString(),
    profile: { name: account.name, phone: account.phone, email: account.email },
    consent: local.consent,
    consentHistory: local.consentLog,
    savedShops: local.saved.map((id) => world.shops[id]?.name).filter((n): n is string => Boolean(n)),
    orders: orders.map((o) => ({
      shop: world.shops[o.shopId]?.name,
      token: o.token,
      status: o.status,
      lines: o.lines.map((l) => ({ name: l.name, qty: l.qty, price: l.price / 100 })),
      total: o.total / 100,
      paid: o.pay,
      placedAt: new Date(o.createdAt).toISOString(),
    })),
    tickets: ticketsOf(world, account).map((t) => ({ ref: ticketRef(t.id), subject: t.subject, shop: t.shopId ? world.shops[t.shopId]?.name : undefined, status: t.status, at: new Date(t.at).toISOString() })),
  };
}

// ---------- W26 offline ----------

/** "#142, ready for pickup" */
export function lastOrderLine(shop: Shop, order: Order) {
  return `#${order.token}, ${stepWord(shop.kind, order.status, order.type).toLowerCase()}`;
}

// ---------- C29 settings ----------

const LANGUAGES: Record<string, string> = { en: "English", te: "తెలుగు", kn: "ಕನ್ನಡ", hi: "हिन्दी" };

/** The language CA03 saved (prefs "language": a code like "te", or the name itself), as it is written. */
export function languageName(value: string | null) {
  if (!value) return "English";
  return LANGUAGES[value] ?? value;
}
