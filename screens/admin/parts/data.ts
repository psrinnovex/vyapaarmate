import type { Shop, ShopKind } from "@/features/sync/model";
import { FOUNDING, monthsLater } from "@/features/billing/plans";

/**
 * Team-console sample data for things the demo sync world does not hold yet (billing, the team,
 * complaints, listing reports, templates, incidents). Copied from the approved boards; times are
 * minutes before the demo session started, so clocks keep counting.
 */

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export const ME = "Admin";
export const ME_EMAIL = "admin@pshrinnovex.in";
export const ME_FROM = "Bengaluru, 49.xx.xx.12";

export const KIND_LABEL: Record<ShopKind, string> = {
  tiffin: "Tiffin centre",
  kitchen: "Cloud kitchen",
  bakery: "Bakery",
  kirana: "Kirana",
  salon: "Salon",
  clinic: "Clinic"
};

export type PlanKey = "free" | "founding" | "growth" | "pro";
export const PLAN_LABEL: Record<PlanKey, string> = { free: "Free", founding: "Pro (Founding)", growth: "Growth", pro: "Pro" };

export interface Billing {
  plan: PlanKey;
  label: string;
  next: string;
  amount: string;
  /** Monthly value before GST, in paise, while the plan is active and paid. */
  monthly: number;
  state: { text: string; tone: string };
}

const BILLING: Record<string, Billing> = {
  s_sai: { plan: "founding", label: "Pro, Founding", next: "26 Feb 2027", amount: "₹0 till then", monthly: 0, state: { text: "Free period", tone: "new" } },
  s_glow: { plan: "growth", label: "Growth monthly", next: "4 Dec", amount: "₹234.82 AutoPay", monthly: 19900, state: { text: "Active", tone: "ok" } },
  s_spice: { plan: "growth", label: "Growth monthly", next: "4 Dec", amount: "₹234.82 AutoPay", monthly: 19900, state: { text: "Active", tone: "ok" } },
  s_anna: { plan: "growth", label: "Growth monthly", next: "24 Nov", amount: "₹234.82", monthly: 0, state: { text: "Payment failed, retry 27 Nov", tone: "bad" } },
  s_bakes: { plan: "pro", label: "Pro yearly", next: "2 Oct 2027", amount: "₹5,888.20 paid", monthly: 41583, state: { text: "Active", tone: "ok" } },
  s_care: { plan: "free", label: "Free", next: "—", amount: "₹0", monthly: 0, state: { text: "Active", tone: "ok" } },
  s_lakshmi: { plan: "founding", label: "Pro, Founding", next: "18 Mar 2027", amount: "₹0 till then", monthly: 0, state: { text: "Waiting approval", tone: "wait" } }
};

const shortDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

/** What a shop pays us. Suspension pauses billing; Founding 100 free months run from the day a shop registered. */
export function billingOf(shop: Shop, suspended: boolean): Billing {
  const freeTill = shop.planEnds ?? (shop.createdAt ? monthsLater(shop.createdAt, FOUNDING.months) : null);
  const base: Billing = BILLING[shop.id] ?? {
    plan: shop.plan === "PRO" ? "founding" : "free",
    label: shop.plan === "PRO" ? "Pro, Founding" : "Free",
    next: shop.plan === "PRO" && freeTill ? shortDate.format(freeTill) : "—",
    amount: shop.plan === "PRO" ? "₹0 till then" : "₹0",
    monthly: 0,
    state: { text: shop.status === "APPROVED" ? (shop.plan === "PRO" ? "Free period" : "Active") : "Waiting approval", tone: shop.status === "APPROVED" ? (shop.plan === "PRO" ? "new" : "ok") : "wait" }
  };
  if (shop.status !== "APPROVED") return { ...base, state: { text: shop.status === "REJECTED" ? "Sent back" : "Waiting approval", tone: "wait" } };
  if (suspended && base.monthly) return { ...base, monthly: 0, state: { text: "Paused, shop suspended", tone: "wait" } };
  return base;
}

export const FOUNDING_LIMIT = 100;

// ---------- Team ----------
export type RoleKey = "Support agent" | "Support lead" | "Admin";
export const ROLES: RoleKey[] = ["Support agent", "Support lead", "Admin"];
export const ROLE_CAN: Record<RoleKey, string> = {
  "Support agent": "Answer tickets, look up orders, see shop details",
  "Support lead": "Plus assign tickets, approve shops, hide listings",
  Admin: "Plus suspend shops, plans and coupons, settings, team, breach response"
};
export interface Member {
  id: string;
  name: string;
  email: string;
  role: RoleKey;
  langs: string;
  now: { text: string; tone: string };
}
export const TEAM: Member[] = [
  { id: "sravani", name: "Sravani", email: "sravani@pshrinnovex.in", role: "Support lead", langs: "Telugu, English", now: { text: "Online", tone: "ok" } },
  { id: "manju", name: "Manjunath", email: "manju@pshrinnovex.in", role: "Support agent", langs: "Kannada, English, Hindi", now: { text: "Online", tone: "ok" } },
  { id: "pooja", name: "Pooja", email: "pooja@pshrinnovex.in", role: "Support agent", langs: "Hindi, English", now: { text: "Away till 2 pm", tone: "wait" } },
  { id: "admin", name: "Admin", email: ME_EMAIL, role: "Admin", langs: "All", now: { text: "Online", tone: "ok" } }
];

// ---------- Coupons ----------
export interface Coupon {
  code: string;
  gives: string;
  used: number | null;
  limit: number | null;
  ends: string;
  on: boolean;
}
export const COUPONS: Coupon[] = [
  { code: "FOUNDING100", gives: "Pro free for 3 months, first 100 shops", used: null, limit: 100, ends: "When 100 are used", on: true },
  { code: "PILOTBLR", gives: "Growth free for 3 months, Bengaluru pilot", used: 18, limit: 40, ends: "31 Jan 2027", on: true },
  { code: "APSTARTUP", gives: "20% off Growth yearly", used: 4, limit: null, ends: "31 Mar 2027", on: true },
  { code: "DIWALI26", gives: "1 month free on any paid plan", used: 37, limit: null, ends: "Ended 15 Nov", on: false }
];

// ---------- Tickets ----------
export type TicketStatus = "OPEN" | "WAITING" | "RESOLVED";
export interface TicketMeta {
  ref: string;
  channel: string;
  kind: string;
  /** Hours we have to reply (complaints: to acknowledge). */
  dueHours: number;
  assignee: string | null;
  language: string;
  orderToken?: number;
}
/** Extra details for the tickets in the sync world (t_1 … t_3). */
export const SYNC_TICKET_META: Record<string, TicketMeta> = {
  t_1: { ref: "VM-2611-0039", channel: "Shop owner, chat", kind: "Payment question", dueHours: 4, assignee: null, language: "Hindi", orderToken: 104 },
  t_2: { ref: "VM-2611-0036", channel: "Shop owner, WhatsApp", kind: "How-to", dueHours: 72, assignee: "Manjunath", language: "Kannada" },
  t_3: { ref: "VM-2611-0038", channel: "Shop owner, chat", kind: "Templates", dueHours: 24, assignee: "Sravani", language: "Telugu" }
};

export interface LocalTicket {
  id: string;
  shopId: string | null;
  shopName: string;
  from: string;
  subject: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: TicketStatus;
  ago: number;
  meta: TicketMeta;
}
/** Customer tickets from the boards; customers' tickets are not in the sync world yet. */
export const LOCAL_TICKETS: LocalTicket[] = [
  {
    id: "T-2291",
    shopId: "s_sai",
    shopName: "Sri Sai Tiffins",
    from: "Kavya Rao",
    subject: "Paid but not confirmed",
    priority: "MEDIUM",
    status: "OPEN",
    ago: 17 * HOUR,
    meta: { ref: "T-20481", channel: "Customer, app", kind: "Payment question", dueHours: 48, assignee: "Sravani", language: "English", orderToken: 142 }
  },
  {
    id: "t_k88",
    shopId: "s_spice",
    shopName: "Spice Box",
    from: "Kavya Rao",
    subject: "Order #88 at Spice Box not handed over",
    priority: "MEDIUM",
    status: "OPEN",
    ago: 28 * HOUR,
    meta: { ref: "VM-2611-0042", channel: "Customer complaint", kind: "Complaint", dueHours: 48, assignee: "Admin", language: "English", orderToken: 88 }
  }
];

export type MsgKind = "them" | "us" | "assistant" | "note" | "card";
export interface Msg {
  id: string;
  kind: MsgKind;
  who: string;
  text: string;
  /** Minutes after the ticket was opened (seed) or a time (added). */
  after?: number;
  at?: number;
}

// ---------- Complaints and data requests (A14) ----------
export interface Complaint {
  id: string;
  type: "listing" | "complaint" | "data";
  shop: string | null;
  about: string;
  from: string;
  /** Minutes before the demo started that it arrived. */
  ago: number;
  /** Clock length in hours from arrival. */
  clock: number;
  clockWord: string;
  /** How the overview names it, when it differs from "about at shop". */
  brief?: string;
  acked?: boolean;
  done?: boolean;
  href?: string;
  next: "review" | "ack" | "ticket" | "export" | null;
}
export const COMPLAINTS: Complaint[] = [
  { id: "c1", type: "listing", shop: "Fresh Bakes", about: "egg puff shown with a veg mark", from: "Customer, from the shop page", ago: 50, clock: 3, clockWord: "left", href: "/admin/listing-reports", next: "review" },
  { id: "c2", type: "complaint", shop: "Spice Box", about: "order #88 not handed over", brief: "order #88 at Spice Box not handed over", from: "Kavya Rao, ticket VM-2611-0042", ago: 28 * 60, clock: 48, clockWord: "to acknowledge", href: "/admin/support/t_k88", next: "ack" },
  { id: "c3", type: "complaint", shop: "Glow Salon", about: "charged for a cancelled booking", from: "Customer, ticket VM-2511-0031", ago: 4 * 24 * 60, clock: 30 * 24, clockWord: "to resolve", acked: true, href: "/admin/support/T-2291", next: "ticket" },
  { id: "c4", type: "data", shop: null, about: "Copy of my data, 3 shops", from: "Customer, verified by OTP", ago: 6 * 24 * 60, clock: 90 * 24, clockWord: "", next: "export" },
  { id: "c5", type: "data", shop: "Spice Box", about: "Withdraw offers consent at Spice Box", from: "Customer, from the app", ago: 2 * 24 * 60, clock: 90 * 24, clockWord: "", done: true, next: null }
];

// ---------- Listing reports (A15) ----------
export interface ListingReport {
  id: string;
  what: string;
  where: string;
  shop: string;
  reason: string;
  by: string;
  ago: number;
  state: "open" | "asked" | "hidden" | "kept";
}
export const REPORTS: ListingReport[] = [
  { id: "r1", what: "Paneer roll marked veg", where: "Fresh Bakes, item", shop: "Fresh Bakes", reason: "Wrong veg mark", by: "Customer", ago: 50, state: "open" },
  { id: "r2", what: "Shop photo", where: "Spice Box, profile", shop: "Spice Box", reason: "Photo of another restaurant", by: "Customer", ago: 20 * 60, state: "asked" },
  { id: "r3", what: "“Cures diabetes” in description", where: "Healthy Bites, item", shop: "Healthy Bites", reason: "Misleading health claim", by: "Team check", ago: 70, state: "hidden" }
];
export const REPORT_HOURS = 3;

// ---------- Deletions (A16) ----------
export interface DeletionJob {
  id: string;
  who: string;
  kind: "Account" | "Shop";
  asked: string;
  what: string;
  state: "done" | "waiting" | "unconfirmed" | "cancelled";
}
export const DELETIONS: DeletionJob[] = [
  { id: "d1", who: "Customer +91 98xxx 21004", kind: "Account", asked: "24 Nov", what: "Profile and consent deleted; bills kept by 3 shops", state: "done" },
  { id: "d2", who: "Annapurna Kirana", kind: "Shop", asked: "20 Nov", what: "Deletes 20 Dec, after the 30-day undo window", state: "waiting" },
  { id: "d3", who: "Customer +91 99xxx 11873", kind: "Account", asked: "Today", what: "Waiting for OTP confirmation", state: "unconfirmed" }
];

// ---------- WhatsApp templates (A19) ----------
export interface Template {
  name: string;
  category: "Utility" | "Marketing";
  langs: string;
  status: "approved" | "rejected" | "review";
  note?: string;
  use: "orders" | "ready" | "queue" | "shop" | "none";
  body: string;
  bodyLang: string;
}
export const TEMPLATES: Template[] = [
  { name: "order_received", category: "Utility", langs: "English, Telugu, Kannada, Hindi", status: "approved", use: "orders", body: "{{shop}}: we got order #{{token}}. It will be ready in about {{minutes}} minutes.", bodyLang: "English" },
  { name: "order_ready", category: "Utility", langs: "English, Telugu, Kannada, Hindi", status: "approved", use: "ready", body: "{{shop}}: మీ ఆర్డర్ #{{token}} సిద్ధంగా ఉంది. కౌంటర్‌లో టోకెన్ చూపించండి.", bodyLang: "Telugu" },
  { name: "queue_turn_near", category: "Utility", langs: "English, Telugu", status: "approved", use: "queue", body: "{{shop}}: token #{{token}}, your turn is next. Please come to the counter.", bodyLang: "English" },
  { name: "weekend_offer", category: "Marketing", langs: "English, Telugu", status: "approved", use: "shop", body: "{{shop}}: {{offer}} this weekend. Reply STOP to stop offers.", bodyLang: "English" },
  { name: "payment_reminder", category: "Utility", langs: "English", status: "rejected", note: "Rewrite: sounded like a demand", use: "none", body: "{{shop}}: pay ₹{{amount}} for order #{{token}} now.", bodyLang: "English" }
];

// ---------- Settings switches (A20) and AI switches (A24) ----------
export const FLAGS: { key: string; label: string; sub?: string; on: boolean }[] = [
  { key: "queue", label: "Clinic token queue", sub: "All cities", on: true },
  { key: "kannada", label: "Kannada app language", on: true },
  { key: "delivery", label: "Delivery", sub: "Not built yet", on: false },
  { key: "menuPhoto", label: "Photo-of-menu import", sub: "Testing with 5 shops", on: false }
];
export const AI_SWITCHES: { key: string; label: string; sub: string; on: boolean }[] = [
  { key: "forecasts", label: "Forecasts", sub: "All shops", on: true },
  { key: "price", label: "Price tips", sub: "Bakeries and tiffins only", on: true },
  { key: "voice", label: "Voice answers", sub: "Telugu, Hindi, English; Kannada in testing", on: true }
];

// ---------- Breach drill (A22) ----------
export const BREACH_STEPS: { text: string; doneAfter: number | null }[] = [
  { text: "Stop the leak: export links switched off", doneAfter: 6 },
  { text: "Keep evidence: logs copied", doneAfter: 10 },
  { text: "Find out who and what: 1 shop's export, 611 customers", doneAfter: 31 },
  { text: "Send CERT-In report", doneAfter: null },
  { text: "Message affected customers and the shop", doneAfter: null },
  { text: "Board report with timeline and fixes", doneAfter: null }
];
/** The drill started this many minutes before the demo session. */
export const BREACH_AGO = 108;

// ---------- Payment events Cashfree sends us (A08) ----------
export interface PayEvent {
  id: string;
  ago: number;
  shop: string;
  event: string;
  amount: number;
  state: { text: string; tone: string };
}
export const PAY_EVENTS: PayEvent[] = [
  { id: "w1", ago: 52, shop: "Glow Salon (Cashfree)", event: "Payment success webhook", amount: 60000, state: { text: "Matched", tone: "ok" } },
  { id: "w2", ago: 98, shop: "Glow Salon (Cashfree)", event: "Payment with no order", amount: 6000, state: { text: "Shop to match", tone: "wait" } },
  { id: "w3", ago: 130, shop: "Spice Box", event: "Customer says paid; no Received tap", amount: 24000, state: { text: "Ticket open", tone: "bad" } },
  { id: "w4", ago: 205, shop: "Fresh Bakes (Cashfree)", event: "Refund pending at bank", amount: 4500, state: { text: "Day 2 of 5", tone: "new" } }
];

// ---------- Shop history (A06) ----------
export interface Note {
  id: string;
  text: string;
  by: string;
  at: number;
}
export function seedHistory(shop: Shop, base: number): Note[] {
  if (shop.id === "s_spice") {
    return [
      { id: "h4", text: "Suspension lifted, FSSAI renewed", by: "Admin", at: base - 35 * MIN },
      { id: "h3", text: "Suspended, FSSAI expired", by: "Admin", at: base - 6 * DAY },
      { id: "h2", text: "Third FSSAI reminder sent", by: "System", at: base - 9 * DAY },
      { id: "h1", text: "Complaint T-20321 resolved", by: "Support", at: base - 15 * DAY },
      { id: "h0", text: "Approved", by: "Admin", at: shop.createdAt + DAY }
    ];
  }
  if (shop.status !== "APPROVED") return [{ id: "h0", text: "Asked to join", by: shop.owner, at: shop.createdAt }];
  return [{ id: "h0", text: "Approved", by: "Admin", at: shop.createdAt + DAY }];
}
