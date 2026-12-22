/**
 * VyapaarSync data model: the rows every screen shows, the change events that move them, and the
 * mutators that turn a user's action into events. The same mutator code runs twice: on the device
 * (optimistic, so a tap answers instantly) and on the server (authoritative, in order). Row ids
 * are derived from the mutation id, so the optimistic row and the confirmed row are the same row.
 *
 * Money is integer paise. Times are epoch milliseconds, shown in Asia/Kolkata.
 */

import { customerFee, type FeeState, type OrderSource } from "../billing/fees";
import { DEFAULT_REACH_KM, MAX_REACH_KM, OWNER_MOVE_KM, distanceKm, inIndia } from "../geo";
import { transliterate } from "../i18n/translit";
import { fssaiError, gstinError, gstinPlaceError } from "../tax-ids";
import { limitsWith, type PlanId } from "../billing/plans";
import { DAY_PATTERN, findOffer, offerDiscount, offerProblem, offerWords, usesBy } from "./offers";
import { handover, type Reason } from "../support/mitra";
import { CAMPAIGN_MAX, campaignAudience, quietHours, type CampaignAudience } from "./campaigns";

export type Paise = number;
export type ShopKind = "tiffin" | "kitchen" | "bakery" | "kirana" | "salon" | "clinic";
/** CLOSED: its owner deleted their account (server/deletion.ts); it never takes orders again. */
export type ShopStatus = "APPROVED" | "PENDING" | "REJECTED" | "CLOSED";
/** The shop's effective plan, kept by the server's billing (features/billing/plans.ts). */
export type Plan = "FREE" | "GROWTH" | "PRO";
export type OrderStatus = "NEW" | "ACCEPTED" | "PREPARING" | "READY" | "DELIVERED" | "CANCELLED";
export type PaymentStatus = "PENDING" | "COMPLETED" | "FAILED" | "REFUNDED";
export type OrderType = "PICKUP" | "DELIVERY" | "DINE_IN" | "SERVICE_AT_LOCATION";
/** ONLINE: paid through the shop's own payment gateway (Pro), verified by the gateway. */
export type PayMethod = "UPI" | "CASH" | "ONLINE";
export type FoodType = "VEG" | "NON_VEG" | "EGG";
/** READ: the customer opened it; CANCELLED: a campaign message stopped before it went; RECEIVED: a customer's reply. */
export type MessageStatus = "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED" | "CANCELLED" | "RECEIVED";
export type Role = "owner" | "customer" | "admin" | "system";

export interface Shop {
  id: string;
  slug: string;
  name: string;
  local: string;
  script: "te" | "kn" | "hi";
  kind: ShopKind;
  tagline: string;
  area: string;
  city: string;
  state: string;
  phone: string;
  upi: string;
  hours: string;
  open: boolean;
  status: ShopStatus;
  plan: Plan;
  /** Paid extras on Growth and Pro (staff phones, screens...), from billing. */
  addons?: Partial<Record<"seat" | "screen" | "tablet" | "outlet", number>>;
  /** When the current paid or free-months period ends (null on Free). */
  planEnds?: number | null;
  planStatus?: "active" | "trialing" | "past_due";
  /** One of the Founding 100: it holds a place, with Pro free for its first months (from billing). */
  founding?: boolean;
  /** Customers can pay online through the shop's own gateway (Pro), verified automatically. */
  autoConfirm?: boolean;
  /** A plan payment the owner made straight to VyapaarMate, while the team checks it (server/billing/direct). */
  planClaim?: PlanClaim | null;
  /** The business's prepaid VyapaarMate balance for per-order fees (server/billing/fees). Private. */
  fees?: FeeState | null;
  /**
   * Who may order now and pay at the counter: everyone (with a verified phone and a good record),
   * only customers who have collected an order here before, or nobody (pay by UPI when ordering).
   */
  counterPay?: "all" | "known" | "off";
  /** Orders above this are paid when ordering, not at the counter (0: no limit). */
  counterMax?: Paise;
  /** The shop's pin, set by the owner at the shop; customers within reachKm discover it. */
  geo?: { lat: number; lng: number } | null;
  /** How far away customers can discover the shop, 1 to 15 km (features/geo). */
  reachKm?: number;
  /** The pin as the team checked it; the owner may fine-tune within OWNER_MOVE_KM of it (private). */
  geoAnchor?: { lat: number; lng: number } | null;
  owner: string;
  legalName: string;
  address: string;
  gstin: string;
  fssai: string;
  /** The GST rate on bills, in basis points (500 is 5%); charged only while the shop has a GSTIN (gstRateOf). */
  gstBps: number;
  /** The last bill and credit note numbers used in a financial year (nextNumber); private to the business. */
  billSeq?: NumberSeq;
  creditSeq?: NumberSeq;
  prepMinutes: number;
  delivery: boolean;
  deliveryFee: Paise;
  createdAt: number;
  reviewNote: string;
  /**
   * New name, address or other checked details an approved shop asked for (CHECKED_SHOP_FIELDS):
   * they go live only once the VyapaarMate team approves them. Private to the business and the team.
   */
  pendingChange?: ShopChange | null;
  /** Image ids (see server/media): the shop's logo, its cover photo and up to 8 more photos. */
  logo?: string | null;
  cover?: string | null;
  photos?: string[];
  /** Sunday's hours when they differ from `hours`, or "Closed"; missing means the same as other days. */
  hoursSun?: string;
  /** Days the shop is shut (YYYY-MM-DD, India); customers can't order or book for them. */
  holidays?: string[];
  /** Ordering rules (B42). Pickup, eat here and orders for later today are on unless turned off. */
  pickup?: boolean;
  dineIn?: boolean;
  laterToday?: boolean;
  /** New orders from customers are accepted at once; they still ring at the counter. */
  autoAccept?: boolean;
  /** Suspended by the VyapaarMate team: closed to customers until the team lifts it. Private. */
  suspended?: { at: number; reason: string } | null;
}

export interface PlanClaim {
  id: string;
  amount: Paise;
  via: "upi" | "bank" | "cash" | "cheque";
  ref: string;
  at: number;
  status: "open" | "confirmed" | "rejected";
  /** A plan payment, or a top-up of the order fees balance. */
  purpose?: "plan" | "fees";
  /** Why the team couldn't find it (rejected). */
  reason?: string;
}

export interface Category {
  id: string;
  shopId: string;
  name: string;
  sort: number;
}

export interface Item {
  id: string;
  shopId: string;
  categoryId: string;
  name: string;
  price: Paise;
  food?: FoodType;
  minutes?: number;
  available: boolean;
  stock: number | null;
  sold: number;
  /** Image id of the item's photo (see server/media). */
  photo?: string | null;
  description?: string;
  /** More sections the item shows in, besides its own (`categoryId`), like a combo also under Breakfast. */
  alsoIn?: string[];
  /** Taken off the menu by the VyapaarMate team after a report; only the team puts it back. */
  hidden?: { at: number; reason: string } | null;
}

/** Whether customers see an item: everything except what the team took off the menu. */
export const onMenu = (item: Pick<Item, "hidden">) => !item.hidden;

/** Whether an item shows in a section: its own, or one it is also listed in. */
export function inSection(item: Pick<Item, "categoryId" | "alsoIn">, categoryId: string) {
  return item.categoryId === categoryId || !!item.alsoIn?.includes(categoryId);
}

export interface Customer {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  updates: boolean;
  offers: boolean;
  orders: number;
  spent: Paise;
  firstAt: number;
  lastAt: number;
}

export interface Line {
  itemId: string;
  name: string;
  qty: number;
  price: Paise;
}

export interface Step {
  status: OrderStatus;
  at: number;
}

export interface Order {
  id: string;
  shopId: string;
  token: number;
  publicToken: string;
  customerId: string;
  customer: string;
  phone: string;
  /** The account that placed it online (set by the server), so it is theirs on every device. */
  account?: string;
  /** The number was typed by someone signed in with an email code, not checked with a code. */
  typedPhone?: boolean;
  type: OrderType;
  lines: Line[];
  subtotal: Paise;
  discount: Paise;
  gst: Paise;
  /** The GST rate the bill was made at (the shop's may change later); 0 without a GSTIN. */
  gstBps?: number;
  /** The bill's serial number in the shop's series for the financial year, like "26-27/14" (GST rule 46). */
  billNo?: string;
  /** The credit note's number when a paid order is refunded, like "CN26-27/3". */
  creditNo?: string;
  deliveryFee: Paise;
  total: Paise;
  offerCode: string;
  status: OrderStatus;
  pay: PaymentStatus;
  method: PayMethod;
  note: string;
  slot: number | null;
  steps: Step[];
  cancelReason: string;
  /** The customer's rating once the order is done (shops see it; clinics are never rated). */
  rating?: { stars: number; tags: string[]; note: string; at: number } | null;
  /**
   * The customer says they paid the shop's UPI ID (with the UPI reference, the UTR, when they gave
   * it). The money went straight to the shop, so the shop confirms it (payment.record) or says it
   * hasn't arrived (payment.unconfirmed). Cleared when either happens.
   */
  claim?: PayClaim | null;
  /** "app": the customer ordered through VyapaarMate (fees apply); "counter": the shop's own bill. */
  source?: OrderSource;
  /** VyapaarMate's handling fee in the total (outside the shop's GST), on app orders. */
  platformFee?: Paise;
  /** The shop marked it not collected (or the customer didn't come for a booking). */
  noShow?: boolean;
  /** The customer says they did collect it; the team looks at it. */
  disputed?: boolean;
  /** The customer cancelled after the shop had started on it. */
  lateCancel?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PayClaim {
  at: number;
  /** The 12-digit UPI reference (UTR) from the payer's UPI app, or "" when not given. */
  ref: string;
  amount: Paise;
  /** True while the shop has yet to check; false once the shop said it hasn't arrived. */
  open: boolean;
  /** How many times the shop said it hadn't arrived (the customer can say paid again after that). */
  tries: number;
}

/** UPI references (UTR / RRN) are 12 digits. */
export const UTR_PATTERN = /^\d{12}$/;

export interface Payment {
  id: string;
  shopId: string;
  orderId: string;
  token: number;
  amount: Paise;
  method: PayMethod;
  status: PaymentStatus;
  ref: string;
  payer: string;
  at: number;
  /**
   * "gateway": verified by the shop's payment gateway; "alert": matched to a payment alert on the
   * shop's own phone (its UPI or bank app); otherwise confirmed by a tap at the shop.
   */
  via?: "shop" | "gateway" | "alert";
}

export interface Message {
  id: string;
  shopId: string;
  customerId: string;
  orderId: string | null;
  /** reply: a customer's WhatsApp reply to the shop (features/sync/campaigns.ts). */
  kind: "update" | "reminder" | "offer" | "reply";
  text: string;
  status: MessageStatus;
  at: number;
  /** A campaign's messages share its id and name (features/sync/campaigns.ts). */
  campaignId?: string;
  campaignName?: string;
  /** A scheduled campaign message waits until then. */
  sendAt?: number;
}

export interface Offer {
  id: string;
  shopId: string;
  code: string;
  title: string;
  /** Percent off (1 to 50); 0 when the offer is a flat amount. */
  percent: number;
  /** A flat amount off instead of a percent (features/sync/offers). */
  rupees?: Paise;
  minOrder: Paise;
  active: boolean;
  uses: number;
  /** First and last day it can be used (YYYY-MM-DD, India); missing means no limit. */
  starts?: string;
  ends?: string;
  /** Times one customer (phone) can use it; missing or 0 means no limit. */
  perCustomer?: number;
}

export interface Ticket {
  id: string;
  shopId: string | null;
  from: string;
  subject: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "OPEN" | "WAITING" | "RESOLVED";
  at: number;
  /** A customer's report about an order: who sent it (to show them their tickets) and what happened. */
  phone?: string | null;
  /** The account that placed the order, so someone signed in by email can follow the ticket. */
  account?: string;
  orderId?: string | null;
  detail?: string;
  /** The conversation with the VyapaarMate team, oldest first (the last 60 messages). */
  thread?: TicketMessage[];
  /** What the asker's device reported when the ticket was opened: app, version, connection, recent problems. */
  device?: string;
  /** Handed to a person from a chat with Mitra on Help, and why (features/support/mitra.ts). */
  via?: "mitra";
  reason?: Reason;
  /**
   * From the public forms (server/intake): a complaint (Raise a complaint), a report about a listing
   * (Report this listing) or a request about personal data. These are in the platform's log.
   */
  type?: "complaint" | "listing" | "data";
  /** The business and item a complaint or report is about. Not `shopId`: the business doesn't see it. */
  aboutShop?: string | null;
  itemId?: string | null;
  /** The phone number typed on a public form, not checked with a code. */
  contact?: string;
}

export interface TicketMessage {
  /** "mitra": what Mitra answered before the chat was handed to a person, worked out again by the rules. */
  by: "team" | "shop" | "customer" | "mitra";
  name: string;
  text: string;
  at: number;
}

/** The most messages a ticket keeps; older ones drop off the start. */
export const TICKET_THREAD_MAX = 60;

// ---------- The VyapaarMate team's own records ----------
// Kept in the platform's log with no shopId, so only the team sees them (server/sync/visibility).
// Rows about a business or a ticket point at it with `ref`, never `shopId`, which would move them
// into that business's log where its people would read them.

/** A note the team keeps on a business or a ticket. */
export interface TeamNote {
  id: string;
  on: "shop" | "ticket";
  ref: string;
  text: string;
  by: string;
  byId: string | null;
  at: number;
}

/** How the team is handling a ticket: who has it, when a complaint was acknowledged, a linked order. */
export interface Case {
  /** The ticket's id. */
  id: string;
  assignee: string | null;
  ackAt: number | null;
  orderId: string | null;
  /** A listing report's outcome. */
  outcome?: "hidden" | "kept" | "asked" | null;
  at: number;
}

/** What the team does when personal data may have leaked, in order (CERT-In wants a report within 6 hours). */
export const INCIDENT_STEPS = [
  "Contain it: stop the leak or the attack",
  "Keep evidence: copy the logs",
  "Find out who and what was affected",
  "Report to CERT-In",
  "Tell the people affected and the Data Protection Board",
  "Write the review with the timeline and fixes"
] as const;

export interface Incident {
  id: string;
  no: number;
  title: string;
  startedAt: number;
  closedAt: number | null;
  /** When each of INCIDENT_STEPS was done, or null. */
  steps: (number | null)[];
  note: string;
  by: string;
}

/** Switches the server enforces for every business. Missing means on. */
export interface Switches {
  id: "switches";
  registrations: boolean;
  offers: boolean;
  mitra: boolean;
  /** Customers' own orders and bookings; a shop's counter bills always work. */
  orders: boolean;
  /** New customer accounts; people who have one still sign in. */
  signups: boolean;
  /** Why Mitra was paused, shown to the team. */
  mitraNote?: string;
  at: number;
  by: string;
}
export const SWITCHES_ID = "switches";
export const SWITCHES_ON: Switches = { id: "switches", registrations: true, offers: true, mitra: true, orders: true, signups: true, at: 0, by: "" };
export const switchesOf = (world: Pick<World, "settings">): Switches => ({ ...SWITCHES_ON, ...world.settings[SWITCHES_ID] });

export type CouponPlan = "growth" | "pro";
/** A code an owner types on Plan and billing: a percentage off the first paid period, or days free. */
export interface Coupon {
  /** The code, upper case. */
  id: string;
  kind: "percent" | "days";
  value: number;
  plan: CouponPlan;
  limit: number | null;
  used: number;
  /** The last day it works (YYYY-MM-DD, India), or null. */
  ends: string | null;
  active: boolean;
  at: number;
  by: string;
}
export const couponPattern = /^[A-Z0-9]{4,20}$/;

/** An account deleted at its owner's request: what went and what stays, never who it was in full. */
export interface Deletion {
  id: string;
  kind: "account";
  who: string;
  what: string;
  at: number;
}

/**
 * Earlier days, for reports and Mitra. `hours` counts orders by hour of day (IST). Sales are the
 * shop's own (order totals less VyapaarMate's handling fee), cancelled orders left out. The server
 * works each day out from the shop's orders (server/sync/history.ts, the same rules as
 * features/mitra/days.ts); the fields marked optional are missing on older stored days.
 */
export interface DayStat {
  shopId: string;
  day: string;
  orders: number;
  sales: Paise;
  topItem: string;
  soldOutAt: string | null;
  hours: number[];
  /** Orders cancelled that day, and the shop's sales they would have been. */
  cancelled?: number;
  cancelledSales?: Paise;
  /** Customers who ordered: each phone number once, and each bill without a number as one. */
  customers?: number;
  /** Money taken off by offers and discounts, and how many orders used an offer code. */
  discount?: Paise;
  offerOrders?: number;
  /** Ratings given on that day's orders: how many, and their stars added up. */
  rated?: number;
  stars?: number;
  /** What sold: item name, quantity, money (paise), money first. */
  items?: [string, number, Paise][];
  /** Payments received that day by method (paise), refunds left out. */
  paid?: Partial<Record<PayMethod, Paise>>;
}

export interface World {
  shops: Record<string, Shop>;
  categories: Record<string, Category>;
  items: Record<string, Item>;
  customers: Record<string, Customer>;
  orders: Record<string, Order>;
  payments: Record<string, Payment>;
  messages: Record<string, Message>;
  offers: Record<string, Offer>;
  tickets: Record<string, Ticket>;
  /** The VyapaarMate team's own records, in the platform's log (only the team receives them). */
  notes: Record<string, TeamNote>;
  cases: Record<string, Case>;
  incidents: Record<string, Incident>;
  settings: Record<string, Switches>;
  coupons: Record<string, Coupon>;
  deletions: Record<string, Deletion>;
  history: DayStat[];
}

export type Table = Exclude<keyof World, "history">;

export type Change =
  | { table: Table; op: "put"; id: string; row: unknown }
  | { table: Table; op: "patch"; id: string; patch: Record<string, unknown> }
  | { table: Table; op: "del"; id: string };

/** One entry of the per-business event log (the server's outbox). */
export interface SyncEvent {
  seq: number;
  id: string;
  shopId: string;
  kind: string;
  summary: string;
  changes: Change[];
  at: number;
  by: string;
  mutationId: string | null;
}

export type EventDraft = Omit<SyncEvent, "seq" | "id" | "at" | "by" | "mutationId">;

export const emptyWorld = (): World => ({
  shops: {},
  categories: {},
  items: {},
  customers: {},
  orders: {},
  payments: {},
  messages: {},
  offers: {},
  tickets: {},
  notes: {},
  cases: {},
  incidents: {},
  settings: {},
  coupons: {},
  deletions: {},
  history: []
});

/** Applies changes immutably: only the tables and rows that changed get new objects. */
export function applyChanges(world: World, changes: Change[]): World {
  if (!changes.length) return world;
  const next: World = { ...world };
  const touched = new Set<Table>();
  for (const change of changes) {
    if (!touched.has(change.table)) {
      (next as unknown as Record<Table, Record<string, unknown>>)[change.table] = { ...world[change.table] };
      touched.add(change.table);
    }
    const table = (next as unknown as Record<Table, Record<string, unknown>>)[change.table];
    if (change.op === "put") table[change.id] = change.row;
    else if (change.op === "del") delete table[change.id];
    else if (table[change.id]) table[change.id] = { ...(table[change.id] as object), ...change.patch };
  }
  return next;
}

export function applyEvent(world: World, event: Pick<SyncEvent, "changes">) {
  return applyChanges(world, event.changes);
}

// ---------- Rules shared by device and server ----------

const nextStatus: Record<OrderStatus, OrderStatus[]> = {
  NEW: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "READY", "DELIVERED", "CANCELLED"],
  PREPARING: ["READY", "DELIVERED", "CANCELLED"],
  READY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: []
};

export function canMove(from: OrderStatus, to: OrderStatus) {
  return nextStatus[from].includes(to);
}

export const isService = (kind: ShopKind) => kind === "salon" || kind === "clinic";
export const isFood = (kind: ShopKind) => kind === "tiffin" || kind === "kitchen" || kind === "bakery";

export const IST_OFFSET_MS = 330 * 60 * 1000;

/** Calendar day in India for a timestamp, as YYYY-MM-DD. */
/** India's financial year (April to March) a time falls in, as "26-27". */
export function fyOf(at: number) {
  const d = new Date(at + IST_OFFSET_MS);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
}

export interface NumberSeq {
  fy: string;
  n: number;
}

/**
 * The next number of a series: one after the last in this financial year, starting again at 1 each
 * April, so every bill has its own consecutive number (GST rule 46). Bills are made one at a time
 * per business on the server, so no two get the same number.
 */
export function nextNumber(seq: NumberSeq | undefined, now: number, prefix = "") {
  const fy = fyOf(now);
  const n = seq?.fy === fy ? seq.n + 1 : 1;
  return { seq: { fy, n }, no: `${prefix}${fy}/${n}` };
}

/** The GST rate a shop charges: only with a GSTIN, since a business without one must not collect GST. */
/** The GST rates, in basis points, a shop's bills can charge (see shop.update). */
export const GST_SHOP_RATES: readonly number[] = [0, 500, 1800];
export const gstRateOf = (shop: Pick<Shop, "gstin" | "gstBps">) => (shop.gstin?.trim() ? shop.gstBps : 0);

/** A counter bill's sums for the screen and its payment QR, worked out exactly as order.counter records them. */
export function counterSums(shop: Pick<Shop, "gstBps" | "gstin">, items: Record<string, Item>, cart: Record<string, number>, discount: number) {
  const lines = Object.entries(cart).filter(([id, qty]) => qty > 0 && items[id]);
  const subtotal = lines.reduce((sum, [id, qty]) => sum + items[id].price * qty, 0);
  const off = Math.min(Math.max(0, Math.floor(discount)), subtotal);
  const taxable = subtotal - off;
  const gst = Math.round((taxable * gstRateOf(shop)) / 10000);
  return { lines, count: lines.reduce((n, [, qty]) => n + qty, 0), subtotal, discount: off, gst, total: taxable + gst };
}

/** What a shop's bill is called: a tax invoice when it charges GST, a bill of supply when registered without GST on it, else a bill. */
export const billKind = (shop: Pick<Shop, "gstin">, order: Pick<Order, "gst">) => (shop.gstin?.trim() ? (order.gst > 0 ? "Tax invoice" : "Bill of supply") : "Bill");

export function istDay(at: number) {
  return new Date(at + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** "2026-12-18 13:45", in India's time, for exports and references. */
export function istStamp(at: number) {
  return new Date(at + IST_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
}

export function istHour(at: number) {
  return new Date(at + IST_OFFSET_MS).getUTCHours();
}

/** Orders for later today can be up to this far ahead (B42 "Up to 3 hours ahead"). */
export const LATER_TODAY_MS = 3 * 60 * 60 * 1000;

/** The shop is shut all day: a holiday the owner added, or a Sunday it closes on. */
export function closedOn(shop: Pick<Shop, "holidays" | "hoursSun">, at: number) {
  if (shop.holidays?.includes(istDay(at))) return true;
  return new Date(at + IST_OFFSET_MS).getUTCDay() === 0 && /^closed$/i.test(shop.hoursSun?.trim() ?? "");
}

export const phonePattern = /^[6-9]\d{9}$/;
export const upiPattern = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
export const fssaiPattern = /^\d{14}$/;

export function cleanPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
}

export class MutationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MutationError";
  }
}

const fail = (message: string): never => {
  throw new MutationError(message);
};

export interface Actor {
  role: Role;
  /** Shop the owner manages; customers and admins have none. */
  shopId: string | null;
  device: string;
  /** The signed-in person's name, for what the team writes (notes, incidents). */
  name?: string;
  /** A customer's phone, proven with a code. Set by the server; a device's own guess is not trusted. */
  phone?: string | null;
  /**
   * The signed-in account, set by the server. Someone who signed in with an email code has no
   * checked phone yet: their orders are theirs through this account.
   */
  account?: string | null;
  /**
   * Whether this customer may order now and pay at the counter, from their record across every
   * shop (server/trust). Set by the server; undefined on devices, where the server decides.
   */
  payAtCounter?: boolean;
}

export interface MutatorContext {
  world: World;
  now: number;
  actor: Actor;
  /** Stable id for a row this mutation creates: the same on the device and on the server. */
  newId: (prefix: string, part?: string) => string;
}

// ---------- Mutations ----------

export interface PlaceOrderArgs {
  shopId: string;
  customer: { name: string; phone: string; updates: boolean; offers: boolean };
  type: OrderType;
  lines: { itemId: string; qty: number }[];
  note?: string;
  slot?: number | null;
  offerCode?: string;
  method: PayMethod;
}

/**
 * A bill made at the counter for a customer who is there in person: a walk-in buying food or
 * groceries, a table eating in, a salon client served without a booking. The shop's own people
 * make it; it can be paid at once (cash or UPI) or collected later, and handed over at once or
 * sent to the kitchen or service queue first.
 */
export interface CounterBillArgs {
  shopId: string;
  lines: { itemId: string; qty: number }[];
  /** Optional at the counter. A phone makes them a regular and can take the bill on WhatsApp. */
  customer?: { name: string; phone: string; updates: boolean } | null;
  type: "PICKUP" | "DINE_IN" | "SERVICE_AT_LOCATION";
  /** How it was paid now, or null to collect the money later. */
  method: "CASH" | "UPI" | null;
  /** True: handed over or served now. False: it waits on the counter board until it is ready. */
  done: boolean;
  /** A flat discount in paise, before GST. */
  discount?: Paise;
  note?: string;
  /** The UPI reference the customer's app showed, if the shop noted it. */
  ref?: string;
}

/** Counter bills: the most of one item, and of different items, on one bill. */
export const COUNTER_MAX_QTY = 999;
export const COUNTER_MAX_LINES = 100;

export interface MutationArgs {
  "order.place": PlaceOrderArgs;
  "order.counter": CounterBillArgs;
  "order.status": { orderId: string; status: OrderStatus; reason?: string };
  "order.cancel": { orderId: string; reason: string };
  "payment.record": { orderId: string; method: PayMethod; ref?: string; via?: "shop" | "alert" };
  "payment.claim": { orderId: string; ref?: string };
  "order.noshow": { orderId: string };
  "order.dispute": { orderId: string };
  "payment.unconfirmed": { orderId: string; note?: string };
  "item.available": { itemId: string; available: boolean };
  "item.price": { itemId: string; price: Paise };
  "item.stock": { itemId: string; stock: number | null };
  "item.add": { shopId: string; categoryId: string; name: string; price: Paise; food?: FoodType; minutes?: number; photo?: string | null; description?: string; alsoIn?: string[] };
  "item.update": { itemId: string; patch: Partial<Pick<Item, "name" | "categoryId" | "food" | "minutes" | "photo" | "description" | "alsoIn">> };
  "category.add": { shopId: string; name: string };
  "category.update": { categoryId: string; name: string };
  "category.order": { shopId: string; ids: string[] };
  "category.remove": { categoryId: string };
  "item.remove": { itemId: string };
  "shop.open": { shopId: string; open: boolean };
  "shop.update": { shopId: string; patch: Partial<Pick<Shop, EditableShopField>> };
  "shop.register": RegisterShopArgs;
  "shop.review": { shopId: string; decision: "APPROVED" | "REJECTED"; note?: string };
  /** The owner sends a shop the team sent back ("Needs changes") for review again. */
  "shop.resubmit": { shopId: string; legalName?: string };
  /** The team approves or declines an approved shop's asked-for details; the owner can withdraw them. */
  "shop.change": {
    shopId: string;
    decision: "APPROVED" | "REJECTED" | "WITHDRAWN";
    note?: string;
    /** The request's `at` the team looked at */ at?: number;
    /** The team's spelling of the name in the shop's language, as it approves */ local?: string;
  };
  "offer.active": { offerId: string; active: boolean };
  "offer.add": { shopId: string; code: string; title: string; percent: number; minOrder: Paise; rupees?: Paise; starts?: string; ends?: string; perCustomer?: number };
  "message.remind": { shopId: string; customerId: string; text: string };
  /**
   * A WhatsApp offer to the business's customers who agreed to offers (features/sync/campaigns.ts),
   * now or at `sendAt`, between 7 am and 9 pm Kolkata time.
   */
  "campaign.send": { shopId: string; name: string; audience: CampaignAudience; text: string; sendAt?: number | null };
  /** Stops a campaign's messages that haven't gone yet. */
  "campaign.cancel": { shopId: string; campaignId: string };
  /** The owner sent a WhatsApp update that did not go by itself, from their own phone. */
  "message.sent": { messageId: string };
  "ticket.status": { ticketId: string; status: Ticket["status"] };
  "ticket.open": { orderId: string; subject: string; detail: string };
  /**
   * A business asks the VyapaarMate team for help, with its device's report attached. `asked` is
   * what the owner asked Mitra first, when Mitra handed the chat over (the subject may then be empty).
   */
  "ticket.ask": { shopId: string; subject: string; detail: string; device?: string; asked?: string[] };
  /**
   * A customer's chat with Mitra handed to a person from VyapaarMate support: their messages to Mitra,
   * anything more they wrote, and the order it is about, if they chose one. Between the customer and
   * VyapaarMate only: the shop doesn't see it.
   */
  "ticket.help": { asked: string[]; detail?: string; name?: string; orderId?: string | null; device?: string };
  /** A message on a ticket: the team, the business or the customer who opened it. */
  "ticket.reply": { ticketId: string; text: string };
  "order.rate": { orderId: string; stars: number; tags: string[]; note: string };
  // ---------- The VyapaarMate team (features/team.ts says which role may do each) ----------
  /** Suspends a business: closed to customers, and its owner can't reopen it until the team lifts it. */
  "shop.suspend": { shopId: string; reason: string };
  "shop.unsuspend": { shopId: string };
  /** Takes an item off the menu after a report; only the team puts it back. */
  "item.hide": { itemId: string; reason: string };
  "item.unhide": { itemId: string };
  /** The team writes to a business first: a ticket in the business's Help, which it can answer. */
  "ticket.notice": { shopId: string; subject: string; detail: string };
  "note.add": { on: "shop" | "ticket"; ref: string; text: string };
  "case.assign": { ticketId: string; assignee: string | null };
  "case.ack": { ticketId: string };
  "case.link": { ticketId: string; orderId: string | null };
  /** Closes a listing report: the item was hidden, kept as it is, or the business was asked to fix it. */
  "report.close": { ticketId: string; outcome: "hidden" | "kept" | "asked"; note?: string };
  "incident.start": { title: string };
  "incident.step": { incidentId: string; step: number; done: boolean };
  "incident.note": { incidentId: string; note: string };
  "incident.close": { incidentId: string; note: string };
  "switch.set": { key: "registrations" | "offers" | "mitra" | "orders" | "signups"; on: boolean; note?: string };
  "coupon.add": { code: string; kind: "percent" | "days"; value: number; plan: CouponPlan; limit: number | null; ends: string | null };
  "coupon.active": { code: string; active: boolean };
}

export type MutationName = keyof MutationArgs;

export interface Mutation<N extends MutationName = MutationName> {
  id: string;
  name: N;
  args: MutationArgs[N];
  at: number;
}

export type EditableShopField =
  | "name"
  | "local"
  | "tagline"
  | "area"
  | "city"
  | "phone"
  | "upi"
  | "hours"
  | "legalName"
  | "address"
  | "gstin"
  | "gstBps"
  | "fssai"
  | "prepMinutes"
  | "delivery"
  | "deliveryFee"
  | "plan"
  | "logo"
  | "cover"
  | "photos"
  | "counterPay"
  | "counterMax"
  | "geo"
  | "reachKm"
  | "hoursSun"
  | "holidays"
  | "pickup"
  | "dineIn"
  | "laterToday"
  | "autoAccept";

export const EDITABLE_SHOP_FIELDS: readonly EditableShopField[] = [
  "name", "local", "tagline", "area", "city", "phone", "upi", "hours", "legalName", "address", "gstin", "gstBps", "fssai",
  "prepMinutes", "delivery", "deliveryFee", "plan", "logo", "cover", "photos", "counterPay", "counterMax", "geo", "reachKm",
  "hoursSun", "holidays", "pickup", "dineIn", "laterToday", "autoAccept"
];

/**
 * Details customers and the law rely on: once a shop is approved, a change to any of these waits for
 * the VyapaarMate team (shop.change), the way the first registration did. Everything else (hours,
 * photos, ordering rules) changes at once.
 */
export const CHECKED_SHOP_FIELDS = ["name", "local", "legalName", "address", "area", "city", "phone", "upi", "gstin", "fssai"] as const;
export type CheckedShopField = (typeof CHECKED_SHOP_FIELDS)[number];

export interface ShopChange {
  patch: Partial<Pick<Shop, CheckedShopField>>;
  at: number;
  /** The team's note when it declined the last request (shown to the owner until the next one). */
  note?: string;
  declined?: boolean;
}

export interface RegisterShopArgs {
  name: string;
  local: string;
  script: Shop["script"];
  kind: ShopKind;
  area: string;
  city: string;
  state: string;
  phone: string;
  owner: string;
  legalName: string;
  address: string;
  gstin: string;
  fssai: string;
  upi: string;
  /** The plan the owner asked for at sign-up (paid plans are bought at checkout); not applied. */
  plan?: Plan;
  /** Where the shop is (the team checks it before approving) and how far its customers come from. */
  geo?: { lat: number; lng: number } | null;
  reachKm?: number;
}

type Mutator<N extends MutationName> = (ctx: MutatorContext, args: MutationArgs[N]) => EventDraft;

function requireShop(ctx: MutatorContext, shopId: string) {
  return ctx.world.shops[shopId] ?? fail("This shop no longer exists.");
}

/** What the shop's plan allows (features/billing/plans.ts). Customers' orders are never limited. */
export function shopLimits(shop: Pick<Shop, "plan" | "addons">) {
  const plan = (shop.plan ?? "FREE").toLowerCase() as PlanId;
  return limitsWith(plan === "growth" || plan === "pro" ? plan : "free", shop.addons ?? {});
}

/** A customer, or the owner of a different business acting as one. */
function actsAsCustomer(ctx: MutatorContext, shopId: string) {
  return ctx.actor.role === "customer" || (ctx.actor.role === "owner" && ctx.actor.shopId !== shopId);
}

/**
 * Whether the person acting placed this order: by the phone they checked, or by their account.
 * Undefined on a device, where only the server knows who is signed in.
 */
function placedBy(actor: Actor, order: Order) {
  if (actor.phone === undefined) return undefined;
  return (Boolean(actor.phone) && actor.phone === order.phone) || (Boolean(actor.account) && actor.account === order.account);
}

/** The VyapaarMate team (the server checks each person's role first, features/team.ts). */
function requireTeam(ctx: MutatorContext) {
  if (ctx.actor.role !== "admin" && ctx.actor.role !== "system") fail("Only the VyapaarMate team can do this.");
  return ctx.actor.name?.trim() || "VyapaarMate team";
}

const said = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function caseOf(ctx: MutatorContext, ticketId: string): Case {
  return ctx.world.cases[ticketId] ?? { id: ticketId, assignee: null, ackAt: null, orderId: null, at: ctx.now };
}

function openIncident(ctx: MutatorContext, incidentId: string) {
  const incident = ctx.world.incidents[incidentId] ?? fail("This incident no longer exists.");
  if (incident.closedAt) fail(`Incident ${incident.no} is closed.`);
  return incident;
}

function requireOwner(ctx: MutatorContext, shopId: string) {
  if (ctx.actor.role === "admin" || ctx.actor.role === "system") return;
  if (ctx.actor.role !== "owner" || ctx.actor.shopId !== shopId) fail("Only this shop's owner can do that.");
}

export function rupees(paise: Paise) {
  return paise / 100;
}

function inr(paise: Paise) {
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: paise % 100 ? 2 : 0, minimumFractionDigits: paise % 100 ? 2 : 0 }).format(paise / 100)}`;
}

function todaysNextToken(world: World, shopId: string, now: number) {
  const day = istDay(now);
  let max = 100;
  for (const order of Object.values(world.orders)) {
    if (order.shopId === shopId && istDay(order.createdAt) === day && order.token > max) max = order.token;
  }
  return max + 1;
}

export function statusWord(kind: ShopKind, status: OrderStatus, type: OrderType = "PICKUP") {
  if (isService(kind)) {
    return { NEW: "Requested", ACCEPTED: "Confirmed", PREPARING: "In progress", READY: "Ready", DELIVERED: "Done", CANCELLED: "Cancelled" }[status];
  }
  if (status === "PREPARING") return kind === "kirana" ? "Packing" : "Preparing";
  if (status === "READY") return kind === "kirana" ? "Packed" : "Ready";
  if (status === "DELIVERED") return type === "DELIVERY" ? "Delivered" : type === "DINE_IN" ? "Served" : "Picked up";
  return { NEW: "New", ACCEPTED: "Accepted", CANCELLED: "Cancelled" }[status as "NEW" | "ACCEPTED" | "CANCELLED"];
}

/** The one next step an owner most likely wants, with the button's words. */
export function nextAction(kind: ShopKind, order: Pick<Order, "status" | "type">): { to: OrderStatus; label: string } | null {
  const service = isService(kind);
  switch (order.status) {
    case "NEW":
      return { to: "ACCEPTED", label: service ? "Confirm booking" : "Accept order" };
    case "ACCEPTED":
      return { to: "PREPARING", label: service ? "Start service" : kind === "kirana" ? "Start packing" : "Start preparing" };
    case "PREPARING":
      return service ? { to: "DELIVERED", label: "Mark done" } : { to: "READY", label: kind === "kirana" ? "Mark packed" : "Mark ready" };
    case "READY":
      return { to: "DELIVERED", label: order.type === "DELIVERY" ? "Mark delivered" : order.type === "DINE_IN" ? "Mark served" : "Mark picked up" };
    default:
      return null;
  }
}

function updateText(shop: Shop, order: Order, status: OrderStatus, reason?: string) {
  const service = isService(shop.kind);
  switch (status) {
    case "ACCEPTED":
      return service
        ? `${shop.name}: your booking #${order.token} is confirmed${order.slot ? ` for ${timeIST(order.slot)}` : ""}.`
        : `${shop.name}: we got order #${order.token}. It will be ready in about ${shop.prepMinutes} minutes.`;
    case "READY":
      return order.type === "DELIVERY"
        ? `${shop.name}: order #${order.token} is on its way.`
        : `${shop.name}: order #${order.token} is ready for pickup.`;
    case "DELIVERED":
      return `${shop.name}: order #${order.token} is complete. Thank you.`;
    case "CANCELLED":
      return `${shop.name}: order #${order.token} was cancelled${reason ? ` (${reason})` : ""}. ${order.method === "ONLINE" && order.pay === "COMPLETED" ? "Your payment goes back to the account that paid." : "Any UPI payment will be refunded."}`;
    default:
      return null;
  }
}

export function timeIST(at: number) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(at);
}

/** A section's name, checked: 2 to 40 letters, not the same as another section of the shop. */
function sectionName(ctx: MutatorContext, shopId: string, raw: string, self: string | null) {
  const name = String(raw ?? "").trim();
  if (name.length < 2) fail("Name the category, like Evening specials.");
  if (name.length > 40) fail("Keep the category name under 40 letters.");
  const taken = Object.values(ctx.world.categories).some((c) => c.shopId === shopId && c.id !== self && c.name.toLowerCase() === name.toLowerCase());
  if (taken) fail(`${name} is already a category.`);
  return name;
}

/** The extra sections an item shows in: the shop's own, without its main one or repeats. */
function otherSections(ctx: MutatorContext, shopId: string, own: string, list: string[] | undefined) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > 10) fail("An item can be in up to 10 more categories.");
  for (const id of list) if (ctx.world.categories[id]?.shopId !== shopId) fail("Choose categories from your own menu.");
  return [...new Set(list.map(String))].filter((id) => id !== own);
}

function messagePut(ctx: MutatorContext, shopId: string, customer: Customer, orderId: string | null, kind: Message["kind"], text: string, part: string): Change {
  const message: Message = { id: ctx.newId("m", part), shopId, customerId: customer.id, orderId, kind, text, status: "QUEUED", at: ctx.now };
  return { table: "messages", op: "put", id: message.id, row: message };
}

export const mutators: { [N in MutationName]: Mutator<N> } = {
  "order.place"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    if (args.method === "ONLINE" && !shop.autoConfirm) fail("This shop takes UPI straight to its own account. Choose UPI or cash.");
    // Another business's owner ordering here is a customer like anyone else.
    const asCustomer = actsAsCustomer(ctx, shop.id);
    if (!asCustomer && ctx.actor.role !== "system") requireOwner(ctx, shop.id);
    if (shop.status === "CLOSED") fail(`${shop.name} has closed on VyapaarMate.`);
    if (shop.status !== "APPROVED") fail(`${shop.name} is not taking orders yet.`);
    if (shop.suspended) fail(`${shop.name} isn't taking orders through VyapaarMate right now. Call or visit the shop.`);
    if (!shop.open) fail(`${shop.name} is closed right now. Try again when it opens (${shop.hours}).`);
    const name = args.customer.name.trim();
    const phone = cleanPhone(args.customer.phone);
    if (name.length < 2) fail("Add your name so the shop knows whose order it is.");
    if (!phonePattern.test(phone)) fail("Enter a 10-digit Indian mobile number.");
    // On the server a customer's phone comes from the code they verified; the order must use it.
    // Someone signed in with an email code has no checked phone yet and orders on the number they type.
    if (asCustomer && ctx.actor.phone !== undefined && ctx.actor.phone !== phone && !(ctx.actor.phone === null && ctx.actor.account)) {
      fail(ctx.actor.phone ? "Orders are placed on the number you verified. Sign in again to use another number." : "Verify your phone number to place the order.");
    }
    if (!Array.isArray(args.lines) || !args.lines.length) fail("Your cart is empty.");
    if (args.lines.length > 60) fail("That is too many different items for one order.");
    if (args.type === "DELIVERY" && !shop.delivery) fail(`${shop.name} does not deliver. Choose pickup.`);
    if (closedOn(shop, args.slot ?? ctx.now)) fail(args.slot ? `${shop.name} is closed that day. Choose another day.` : `${shop.name} is closed today. Try again on another day.`);
    // The owner's ordering rules (B42) bind customers; the counter can still take any order.
    if (asCustomer) {
      if (args.type === "PICKUP" && shop.pickup === false) fail(`${shop.name} isn't taking pickup orders right now. Choose eat here.`);
      if (args.type === "DINE_IN" && shop.dineIn === false) fail(`Eat here is off at ${shop.name} right now. Choose pickup.`);
      if (!isService(shop.kind) && args.slot) {
        if (shop.laterToday === false) fail(`${shop.name} isn't taking orders for later today. Order for now.`);
        if (args.slot - ctx.now > LATER_TODAY_MS + 5 * 60_000) fail("Orders for later can be up to 3 hours ahead. Choose an earlier time.");
      }
    }
    // The business's VyapaarMate balance can't cover more orders: online orders wait for a top-up.
    if (asCustomer && shop.fees?.paused) fail(`${shop.name} isn't taking orders through VyapaarMate right now. Call or visit the shop.`);

    const changes: Change[] = [];
    const lines: Line[] = [];
    for (const line of args.lines) {
      const item = ctx.world.items[line.itemId];
      if (!item || item.shopId !== shop.id || !onMenu(item)) fail("Something in your cart is no longer on the menu.");
      const it = item as Item;
      const qty = Math.floor(line.qty);
      if (qty < 1 || qty > 50) fail(`Choose between 1 and 50 of ${it.name}.`);
      if (!it.available) fail(`${it.name} just sold out. Remove it to continue.`);
      if (it.stock !== null && it.stock < qty) fail(`Only ${it.stock} ${it.name} left. Change the quantity to continue.`);
      lines.push({ itemId: it.id, name: it.name, qty, price: it.price });
      const stock = it.stock === null ? null : it.stock - qty;
      changes.push({ table: "items", op: "patch", id: it.id, patch: { stock, sold: it.sold + qty, available: stock === null ? it.available : stock > 0 } });
    }

    const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
    let discount = 0;
    let offerCode = "";
    if (args.offerCode) {
      const offer = findOffer(ctx.world.offers, shop.id, args.offerCode);
      const problem = offerProblem(offer, args.offerCode, shop.name, subtotal, istDay(ctx.now), offer ? usesBy(ctx.world.orders, shop.id, phone, offer.code) : 0);
      if (problem) fail(problem);
      const o = offer as Offer;
      discount = offerDiscount(o, subtotal);
      offerCode = o.code;
      changes.push({ table: "offers", op: "patch", id: o.id, patch: { uses: o.uses + 1 } });
    }
    const deliveryFee = args.type === "DELIVERY" ? shop.deliveryFee : 0;
    const taxable = subtotal - discount;
    const gstBps = gstRateOf(shop);
    const gst = Math.round((taxable * gstBps) / 10000);
    const source: OrderSource = asCustomer ? "app" : "counter";
    const platformFee = customerFee(source, taxable);
    const total = taxable + gst + deliveryFee + platformFee;

    const existing = Object.values(ctx.world.customers).find((c) => c.shopId === shop.id && c.phone === phone);
    // Paying at the counter means the shop makes it before being paid, so it is earned: a verified
    // phone and no recent missed orders (the server says), within the shop's own rule and limit.
    // Clinics never refuse a patient for this; they may ask new patients to pay when booking.
    if (asCustomer && args.method === "CASH") {
      const clinic = shop.kind === "clinic";
      if (!clinic && ctx.actor.payAtCounter === false) {
        fail(ctx.actor.phone === null ? "Pay now by UPI for this order. Paying at the counter needs a phone number checked with a code." : "Pay now by UPI for this order. Paying at the counter opens again once you collect a few orders on time.");
      }
      if (shop.counterPay === "off") fail(`${shop.name} takes payment when you ${isService(shop.kind) ? "book" : "order"}. Pay now by UPI.`);
      if (shop.counterPay === "known" && !(existing && existing.orders > 0 && existing.spent > 0)) fail(`${shop.name} asks first-time customers to pay when they ${isService(shop.kind) ? "book" : "order"}. Pay now by UPI.`);
      if (shop.counterMax && total > shop.counterMax) fail(`${isService(shop.kind) ? "Bookings" : "Orders"} above ${inr(shop.counterMax)} are paid when you ${isService(shop.kind) ? "book" : "order"} at ${shop.name}. Pay now by UPI.`);
    }
    const customer: Customer = existing
      ? { ...existing, name, updates: args.customer.updates, offers: args.customer.offers, orders: existing.orders + 1, lastAt: ctx.now }
      : { id: ctx.newId("c"), shopId: shop.id, name, phone, updates: args.customer.updates, offers: args.customer.offers, orders: 1, spent: 0, firstAt: ctx.now, lastAt: ctx.now };
    changes.push({ table: "customers", op: "put", id: customer.id, row: customer });

    const token = todaysNextToken(ctx.world, shop.id, ctx.now);
    const bill = nextNumber(shop.billSeq, ctx.now);
    changes.push({ table: "shops", op: "patch", id: shop.id, patch: { billSeq: bill.seq } });
    // "Accept orders by itself": the customer hears at once; the order still rings at the counter.
    const accepted = asCustomer && shop.autoAccept === true;
    const order: Order = {
      id: ctx.newId("o"),
      shopId: shop.id,
      token,
      publicToken: ctx.newId("t").replace(/[^a-z0-9]/gi, "").slice(-12).toLowerCase(),
      customerId: customer.id,
      customer: name,
      phone,
      ...(asCustomer && ctx.actor.account ? { account: ctx.actor.account } : {}),
      ...(asCustomer && ctx.actor.phone === null && ctx.actor.account ? { typedPhone: true } : {}),
      type: args.type,
      lines,
      subtotal,
      discount,
      gst,
      gstBps,
      billNo: bill.no,
      deliveryFee,
      total,
      offerCode,
      status: accepted ? "ACCEPTED" : "NEW",
      pay: "PENDING",
      method: args.method,
      note: (args.note ?? "").trim().slice(0, 240),
      slot: args.slot ?? null,
      steps: accepted ? [{ status: "NEW", at: ctx.now }, { status: "ACCEPTED", at: ctx.now }] : [{ status: "NEW", at: ctx.now }],
      cancelReason: "",
      source,
      ...(platformFee ? { platformFee } : {}),
      createdAt: ctx.now,
      updatedAt: ctx.now
    };
    changes.push({ table: "orders", op: "put", id: order.id, row: order });
    const acceptedText = accepted ? updateText(shop, order, "ACCEPTED") : null;
    if (acceptedText && customer.updates) changes.push(messagePut(ctx, shop.id, customer, order.id, "update", acceptedText, "accepted"));
    const what = isService(shop.kind) ? "booking" : "order";
    return { shopId: shop.id, kind: "order.placed", summary: `New ${what} #${token} from ${name}, ${inr(total)}`, changes };
  },

  "order.counter"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    if (shop.status !== "APPROVED") fail("Bills start once VyapaarMate approves your shop.");
    if (!Array.isArray(args.lines) || !args.lines.length) fail("Tap the items the customer is buying first.");
    if (args.lines.length > COUNTER_MAX_LINES) fail(`A bill holds up to ${COUNTER_MAX_LINES} different items. Make a second bill for the rest.`);
    if (!["PICKUP", "DINE_IN", "SERVICE_AT_LOCATION"].includes(args.type)) fail("Choose takeaway, eat here or service at the shop.");
    if (args.method !== null && args.method !== "CASH" && args.method !== "UPI") fail("Choose cash, UPI or collect later.");

    const changes: Change[] = [];
    const lines: Line[] = [];
    const sold: Record<string, number> = {};
    for (const line of args.lines) {
      const item = ctx.world.items[line.itemId];
      if (!item || item.shopId !== shop.id) fail("Something on this bill is no longer on your list. Take it off to continue.");
      const it = item as Item;
      const qty = Math.floor(line.qty);
      if (!(qty >= 1 && qty <= COUNTER_MAX_QTY)) fail(`Choose between 1 and ${COUNTER_MAX_QTY} of ${it.name}.`);
      const existing = lines.find((l) => l.itemId === it.id);
      if (existing) existing.qty += qty;
      else lines.push({ itemId: it.id, name: it.name, qty, price: it.price });
      sold[it.id] = (sold[it.id] ?? 0) + qty;
    }
    // The goods are in the customer's hands, so the count follows them even past what was recorded.
    for (const [itemId, qty] of Object.entries(sold)) {
      const it = ctx.world.items[itemId];
      const stock = it.stock === null ? null : Math.max(0, it.stock - qty);
      changes.push({ table: "items", op: "patch", id: it.id, patch: { stock, sold: it.sold + qty, available: stock === null ? it.available : stock > 0 } });
    }

    const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0);
    const discount = Math.floor(Number(args.discount ?? 0));
    if (!(discount >= 0) || discount > subtotal) fail("The discount can't be more than the bill.");
    const taxable = subtotal - discount;
    const gstBps = gstRateOf(shop);
    const gst = Math.round((taxable * gstBps) / 10000);
    const total = taxable + gst;

    const rawPhone = cleanPhone(args.customer?.phone ?? "");
    if (rawPhone && !phonePattern.test(rawPhone)) fail("Enter a 10-digit Indian mobile number, or leave it empty.");
    const name = (args.customer?.name ?? "").trim().slice(0, 80) || "Walk-in";
    let customer: Customer | null = null;
    if (rawPhone) {
      const known = Object.values(ctx.world.customers).find((c) => c.shopId === shop.id && c.phone === rawPhone);
      const updates = !!args.customer?.updates;
      customer = known
        ? { ...known, name: name === "Walk-in" ? known.name : name, updates: updates || known.updates, orders: known.orders + 1, spent: args.done ? known.spent + total : known.spent, lastAt: ctx.now }
        : { id: ctx.newId("c"), shopId: shop.id, name, phone: rawPhone, updates, offers: false, orders: 1, spent: args.done ? total : 0, firstAt: ctx.now, lastAt: ctx.now };
      changes.push({ table: "customers", op: "put", id: customer.id, row: customer });
    }

    const paid = args.method !== null;
    const token = todaysNextToken(ctx.world, shop.id, ctx.now);
    const bill = nextNumber(shop.billSeq, ctx.now);
    const steps: Step[] = args.done
      ? [{ status: "NEW", at: ctx.now }, { status: "ACCEPTED", at: ctx.now }, { status: "DELIVERED", at: ctx.now }]
      : [{ status: "NEW", at: ctx.now }, { status: "ACCEPTED", at: ctx.now }];
    const order: Order = {
      id: ctx.newId("o"),
      shopId: shop.id,
      token,
      publicToken: ctx.newId("t").replace(/[^a-z0-9]/gi, "").slice(-12).toLowerCase(),
      customerId: customer?.id ?? "",
      customer: customer?.name ?? name,
      phone: rawPhone,
      type: args.type,
      lines,
      subtotal,
      discount,
      gst,
      gstBps,
      billNo: bill.no,
      deliveryFee: 0,
      total,
      offerCode: "",
      status: args.done ? "DELIVERED" : "ACCEPTED",
      pay: paid ? "COMPLETED" : "PENDING",
      method: args.method ?? "CASH",
      note: (args.note ?? "").trim().slice(0, 240),
      slot: null,
      steps,
      cancelReason: "",
      source: "counter",
      createdAt: ctx.now,
      updatedAt: ctx.now
    };
    changes.push({ table: "orders", op: "put", id: order.id, row: order });
    changes.push({ table: "shops", op: "patch", id: shop.id, patch: { billSeq: bill.seq } });
    if (paid) {
      const payment: Payment = {
        id: ctx.newId("p"),
        shopId: shop.id,
        orderId: order.id,
        token,
        amount: total,
        method: args.method as PayMethod,
        status: "COMPLETED",
        ref: (args.ref ?? "").trim().slice(0, 60) || (args.method === "UPI" ? "UPI at the counter" : "Cash at the counter"),
        payer: order.customer,
        at: ctx.now,
        via: "shop"
      };
      changes.push({ table: "payments", op: "put", id: payment.id, row: payment });
    }
    // The bill goes on WhatsApp only when the customer asked for it at the counter.
    if (customer && args.customer?.updates) {
      const how = paid ? `, paid by ${args.method === "UPI" ? "UPI" : "cash"}` : "";
      changes.push(messagePut(ctx, shop.id, customer, order.id, "update", `${shop.name}: bill #${token} for ${inr(total)}${how}. Thank you.`, "bill"));
    }
    const what = paid ? `paid by ${args.method === "UPI" ? "UPI" : "cash"}` : "to collect";
    return { shopId: shop.id, kind: "order.billed", summary: `Bill #${token} for ${order.customer}, ${inr(total)} ${what}`, changes };
  },

  "order.status"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    requireOwner(ctx, shop.id);
    if (order.status === args.status) fail(`Order #${order.token} is already ${statusWord(shop.kind, args.status, order.type).toLowerCase()}.`);
    if (!canMove(order.status, args.status)) {
      fail(`Order #${order.token} is ${statusWord(shop.kind, order.status, order.type).toLowerCase()}, so it can't be marked ${statusWord(shop.kind, args.status, order.type).toLowerCase()}.`);
    }
    if (args.status === "CANCELLED" && !(args.reason ?? "").trim()) fail("Add a reason so the customer knows why.");
    // A paid bill that is cancelled is refunded, with a credit note of its own number (GST rule 53).
    const credit = args.status === "CANCELLED" && order.pay === "COMPLETED" ? nextNumber(shop.creditSeq, ctx.now, "CN") : null;
    const changes: Change[] = [
      {
        table: "orders",
        op: "patch",
        id: order.id,
        patch: {
          status: args.status,
          updatedAt: ctx.now,
          steps: [...order.steps, { status: args.status, at: ctx.now }],
          cancelReason: args.status === "CANCELLED" ? (args.reason ?? "").trim() : order.cancelReason,
          pay: args.status === "CANCELLED" && order.pay === "COMPLETED" ? "REFUNDED" : order.pay,
          ...(credit ? { creditNo: credit.no } : {})
        }
      }
    ];
    if (credit) changes.push({ table: "shops", op: "patch", id: shop.id, patch: { creditSeq: credit.seq } });
    if (args.status === "CANCELLED") {
      for (const line of order.lines) {
        const item = ctx.world.items[line.itemId];
        if (item && item.stock !== null) changes.push({ table: "items", op: "patch", id: item.id, patch: { stock: item.stock + line.qty, available: true, sold: Math.max(0, item.sold - line.qty) } });
      }
      const paid = Object.values(ctx.world.payments).find((p) => p.orderId === order.id && p.status === "COMPLETED");
      if (paid) changes.push({ table: "payments", op: "patch", id: paid.id, patch: { status: "REFUNDED" } });
    }
    if (args.status === "DELIVERED") {
      const customer = ctx.world.customers[order.customerId];
      if (customer) changes.push({ table: "customers", op: "patch", id: customer.id, patch: { spent: customer.spent + order.total, lastAt: ctx.now } });
    }
    const customer = ctx.world.customers[order.customerId];
    const text = updateText(shop, order, args.status, args.reason);
    if (customer?.updates && text) changes.push(messagePut(ctx, shop.id, customer, order.id, "update", text, args.status.toLowerCase()));
    const word = statusWord(shop.kind, args.status, order.type);
    return { shopId: shop.id, kind: `order.${args.status.toLowerCase()}`, summary: `#${order.token} ${word.toLowerCase()}`, changes };
  },

  "order.cancel"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    const reason = (args.reason ?? "").trim();
    if (!reason) fail("Tell the shop why, so they can plan.");
    const byCustomer = actsAsCustomer(ctx, shop.id);
    let late = false;
    if (byCustomer) {
      if (placedBy(ctx.actor, order) !== true) fail("Only the person who placed this order can cancel it.");
      const booking = isService(shop.kind);
      const early = order.status === "NEW" || (booking && order.status === "ACCEPTED" && order.slot !== null && order.slot - ctx.now > 2 * 60 * 60 * 1000);
      // An order the shop has accepted is being made: cancelling it then would leave the shop with
      // the food, so the customer calls the shop instead (docs/fees-and-trust.md).
      if (!early && !booking) fail("The shop has already accepted this order. Call them to change it.");
      // A booking close to its time: an unpaid one can still be cancelled (better than not coming)
      // and counts as a late cancel; clinics take a patient's cancel at any time.
      const unpaid = order.pay === "PENDING" && order.status !== "DELIVERED" && order.status !== "CANCELLED";
      if (!early && !(unpaid && shop.kind === "clinic")) {
        if (!unpaid) fail("This booking is less than two hours away. Call the shop to change it.");
        late = true;
      }
    } else {
      requireOwner(ctx, shop.id);
    }
    const draft = mutators["order.status"]({ ...ctx, actor: { ...ctx.actor, role: "system" } }, { orderId: order.id, status: "CANCELLED", reason: byCustomer ? `Cancelled by the customer${late ? " after it was started" : ""}: ${reason}` : reason });
    if (late) draft.changes = draft.changes.map((c) => (c.table === "orders" && c.id === order.id && c.op === "patch" ? { ...c, patch: { ...c.patch, lateCancel: true } } : c));
    return { ...draft, kind: "order.cancelled", summary: `#${order.token} cancelled${byCustomer ? " by the customer" : ""}` };
  },

  "payment.record"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    // Money goes straight to the shop's UPI; the shop (or, later, its bank feed) says when it arrived.
    if (actsAsCustomer(ctx, shop.id)) fail("The shop confirms your payment when the money reaches them.");
    requireOwner(ctx, shop.id);
    if (order.pay === "COMPLETED") fail(`Order #${order.token} is already paid.`);
    if (order.status === "CANCELLED") fail(`Order #${order.token} was cancelled, so it can't be paid.`);
    const payment: Payment = {
      id: ctx.newId("p"),
      shopId: shop.id,
      orderId: order.id,
      token: order.token,
      amount: order.total,
      method: args.method,
      status: "COMPLETED",
      ref: args.ref?.trim() || (args.method === "UPI" ? order.claim?.ref || `DEMO${String(ctx.now).slice(-8)}` : "Cash at counter"),
      payer: order.customer,
      at: ctx.now,
      ...(args.via === "alert" ? { via: "alert" as const } : {})
    };
    const changes: Change[] = [
      { table: "payments", op: "put", id: payment.id, row: payment },
      { table: "orders", op: "patch", id: order.id, patch: { pay: "COMPLETED", method: args.method, updatedAt: ctx.now, ...(order.claim ? { claim: null } : {}) } }
    ];
    const customer = ctx.world.customers[order.customerId];
    if (customer?.updates) changes.push(messagePut(ctx, shop.id, customer, order.id, "update", `${shop.name}: ${inr(order.total)} received for order #${order.token}. Thank you.`, "paid"));
    return { shopId: shop.id, kind: "payment.received", summary: `${inr(order.total)} received by ${args.method === "UPI" ? "UPI" : args.method === "ONLINE" ? "online payment" : "cash"} for #${order.token}`, changes };
  },

  "payment.claim"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    if (!actsAsCustomer(ctx, shop.id)) fail("The customer says when they have paid; the shop taps Received.");
    if (placedBy(ctx.actor, order) === false) fail("Only the person who placed this order can say it is paid.");
    if (order.pay === "COMPLETED") fail(`${shop.name} has already received this payment.`);
    if (order.status === "CANCELLED") fail("This order was cancelled, so there is nothing to pay.");
    const ref = String(args.ref ?? "").replace(/\s+/g, "");
    if (ref && !UTR_PATTERN.test(ref)) fail("The UPI reference is the 12-digit number in your UPI app's payment details.");
    const prev = order.claim;
    if (prev?.open && prev.ref === (ref || prev.ref) && ctx.now - prev.at < 60_000) fail(`${shop.name} has your message. They confirm when the money shows in their UPI app.`);
    const claim: PayClaim = { at: ctx.now, ref: ref || prev?.ref || "", amount: order.total, open: true, tries: prev?.tries ?? 0 };
    return {
      shopId: shop.id,
      kind: "payment.claimed",
      summary: `#${order.token} says paid ${inr(order.total)} by UPI${claim.ref ? `, reference ending ${claim.ref.slice(-4)}` : ""}`,
      changes: [{ table: "orders", op: "patch", id: order.id, patch: { claim, method: "UPI", updatedAt: ctx.now } }]
    };
  },

  "payment.unconfirmed"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    requireOwner(ctx, shop.id);
    if (order.pay === "COMPLETED") fail(`Order #${order.token} is already paid.`);
    const open = order.claim?.open ? order.claim : fail(`Nobody is waiting on a check for order #${order.token}.`);
    const changes: Change[] = [{ table: "orders", op: "patch", id: order.id, patch: { claim: { ...open, open: false, tries: open.tries + 1 }, updatedAt: ctx.now } }];
    const customer = ctx.world.customers[order.customerId];
    const note = String(args.note ?? "").trim().slice(0, 160);
    if (customer?.updates) {
      changes.push(messagePut(ctx, shop.id, customer, order.id, "update", `${shop.name}: ${inr(order.total)} for order #${order.token} hasn't reached us yet.${note ? ` ${note}` : ""} Check your UPI app, or pay at the counter.`, "unpaid"));
    }
    return { shopId: shop.id, kind: "payment.unconfirmed", summary: `#${order.token}: ${inr(order.total)} not received yet`, changes };
  },

  "order.noshow"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    requireOwner(ctx, shop.id);
    const booking = isService(shop.kind);
    if (order.pay !== "PENDING") fail(`#${order.token} is paid${order.pay === "COMPLETED" ? "; hand it over or refund it" : ""}.`);
    if (order.status === "CANCELLED" || order.status === "DELIVERED") fail(`#${order.token} is already closed.`);
    if (order.source === "counter") fail("Counter bills are cancelled, not marked not collected.");
    // Only once the customer has truly had time to come: 30 minutes after it was ready, or 15
    // minutes after a booking's time.
    if (booking) {
      if (!order.slot || ctx.now < order.slot + 15 * 60_000) fail("Mark it 15 minutes after the booking time, if they still haven't come.");
    } else {
      const ready = [...order.steps].reverse().find((s) => s.status === "READY")?.at ?? fail("Mark the order ready first; the customer is told and has 30 minutes to come.");
      if (ctx.now < ready + 30 * 60_000) fail(`Give them until ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(ready + 30 * 60_000)}: 30 minutes after it was ready.`);
    }
    const reason = booking ? "The customer did not come" : "Not collected";
    const draft = mutators["order.status"]({ ...ctx, actor: { ...ctx.actor, role: "system" } }, { orderId: order.id, status: "CANCELLED", reason });
    const changes = draft.changes.map((c) => (c.table === "orders" && c.id === order.id && c.op === "patch" ? { ...c, patch: { ...c.patch, noShow: true } } : c));
    const customer = ctx.world.customers[order.customerId];
    // Replace the usual cancel message with one that lets them say they did collect it.
    const filtered = changes.filter((c) => c.table !== "messages");
    if (customer?.updates) {
      filtered.push(messagePut(ctx, shop.id, customer, order.id, "update", `${shop.name}: ${booking ? `your booking #${order.token} was missed` : `order #${order.token} was not collected`}. If ${booking ? "you came" : "you did collect it"}, open the order and tap I collected it.`, "noshow"));
    }
    return { shopId: shop.id, kind: "order.noshow", summary: `#${order.token} ${booking ? "missed" : "not collected"}`, changes: filtered };
  },

  "order.dispute"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    if (!actsAsCustomer(ctx, shop.id)) fail("Only the customer can say this.");
    if (placedBy(ctx.actor, order) === false) fail("Only the person who placed this order can say this.");
    if (!order.noShow) fail("This order isn't marked as not collected.");
    if (order.disputed) fail("The VyapaarMate team already has this and will call you.");
    if (ctx.now - order.updatedAt > 7 * 24 * 60 * 60_000) fail("This was more than 7 days ago. Write to us from Help.");
    const ticket: Ticket = {
      id: ctx.newId("tk"),
      shopId: shop.id,
      from: order.customer,
      subject: `Says they collected #${order.token}`,
      priority: "HIGH",
      status: "OPEN",
      at: ctx.now,
      phone: order.phone,
      ...(order.account ? { account: order.account } : {}),
      orderId: order.id,
      detail: `${shop.name} marked ${isService(shop.kind) ? "booking" : "order"} #${order.token} (${inr(order.total)}) as not collected; the customer says they collected it.`
    };
    return {
      shopId: shop.id,
      kind: "order.disputed",
      summary: `#${order.token}: customer says they collected it`,
      changes: [
        { table: "orders", op: "patch", id: order.id, patch: { disputed: true, updatedAt: ctx.now } },
        { table: "tickets", op: "put", id: ticket.id, row: ticket }
      ]
    };
  },

  "item.available"(ctx, args) {
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    requireOwner(ctx, item.shopId);
    const stock = args.available && item.stock === 0 ? null : item.stock;
    return {
      shopId: item.shopId,
      kind: "item.availability",
      summary: `${item.name} ${args.available ? "back in stock" : "marked sold out"}`,
      changes: [{ table: "items", op: "patch", id: item.id, patch: { available: args.available, stock } }]
    };
  },

  "item.price"(ctx, args) {
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    requireOwner(ctx, item.shopId);
    if (!Number.isInteger(args.price) || args.price < 100 || args.price > 10_000_000) fail("Enter a price between ₹1 and ₹1,00,000.");
    return {
      shopId: item.shopId,
      kind: "item.price",
      summary: `${item.name} now ${inr(args.price)}`,
      changes: [{ table: "items", op: "patch", id: item.id, patch: { price: args.price } }]
    };
  },

  "item.stock"(ctx, args) {
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    requireOwner(ctx, item.shopId);
    if (args.stock !== null && (!Number.isInteger(args.stock) || args.stock < 0 || args.stock > 9999)) fail("Stock must be a whole number up to 9,999.");
    return {
      shopId: item.shopId,
      kind: "item.stock",
      summary: args.stock === null ? `${item.name} stock not tracked` : `${item.name} stock set to ${args.stock}`,
      changes: [{ table: "items", op: "patch", id: item.id, patch: { stock: args.stock, available: args.stock === null ? item.available : args.stock > 0 } }]
    };
  },

  "item.add"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    const name = args.name.trim();
    if (name.length < 2) fail("Give the item a name.");
    if (!ctx.world.categories[args.categoryId] || ctx.world.categories[args.categoryId].shopId !== shop.id) fail("Choose a category for this item.");
    if (!Number.isInteger(args.price) || args.price < 100) fail("Enter a price of ₹1 or more.");
    // Food shops mark every item veg, egg or non-veg (FSSAI); other shops carry no mark.
    const food = isFood(shop.kind) ? args.food : undefined;
    if (isFood(shop.kind) && !["VEG", "NON_VEG", "EGG"].includes(String(food))) fail("Choose veg, egg or non-veg for this item.");
    const duplicate = Object.values(ctx.world.items).some((i) => i.shopId === shop.id && i.name.toLowerCase() === name.toLowerCase());
    if (duplicate) fail(`${name} is already on your list.`);
    const cap = shopLimits(shop).items;
    if (Object.values(ctx.world.items).filter((i) => i.shopId === shop.id).length >= cap) fail(`The Free plan holds ${cap} items. Move to Growth for an unlimited menu.`);
    const item: Item = { id: ctx.newId("i"), shopId: shop.id, categoryId: args.categoryId, name, price: args.price, available: true, stock: null, sold: 0 };
    if (food) item.food = food;
    if (args.minutes) item.minutes = args.minutes;
    if (args.photo) item.photo = args.photo;
    if (args.description?.trim()) item.description = args.description.trim().slice(0, 300);
    const alsoIn = otherSections(ctx, shop.id, args.categoryId, args.alsoIn);
    if (alsoIn.length) item.alsoIn = alsoIn;
    return { shopId: shop.id, kind: "item.added", summary: `${name} added at ${inr(args.price)}`, changes: [{ table: "items", op: "put", id: item.id, row: item }] };
  },

  "item.update"(ctx, args) {
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    requireOwner(ctx, item.shopId);
    const patch: Record<string, unknown> = {};
    const p = args.patch ?? {};
    if (p.name !== undefined) {
      const name = String(p.name).trim();
      if (name.length < 2) fail("Give the item a name.");
      const duplicate = Object.values(ctx.world.items).some((i) => i.shopId === item.shopId && i.id !== item.id && i.name.toLowerCase() === name.toLowerCase());
      if (duplicate) fail(`${name} is already on your list.`);
      patch.name = name;
    }
    if (p.categoryId !== undefined) {
      const category = ctx.world.categories[p.categoryId];
      if (!category || category.shopId !== item.shopId) fail("Choose a category for this item.");
      patch.categoryId = p.categoryId;
    }
    if (p.food !== undefined) {
      if (!["VEG", "NON_VEG", "EGG"].includes(String(p.food))) fail("Choose veg, egg or non-veg.");
      patch.food = p.food;
    }
    if (p.minutes !== undefined) {
      const minutes = Number(p.minutes);
      if (!Number.isInteger(minutes) || minutes < 0 || minutes > 600) fail("Enter the time in minutes, up to 600.");
      patch.minutes = minutes;
    }
    if (p.photo !== undefined) patch.photo = p.photo ? String(p.photo).slice(0, 80) : null;
    if (p.description !== undefined) patch.description = String(p.description).trim().slice(0, 300);
    if (p.alsoIn !== undefined || patch.categoryId !== undefined) {
      const own = String(patch.categoryId ?? item.categoryId);
      patch.alsoIn = otherSections(ctx, item.shopId, own, p.alsoIn ?? item.alsoIn);
    }
    if (!Object.keys(patch).length) fail("Nothing changed.");
    return { shopId: item.shopId, kind: "item.updated", summary: `${String(patch.name ?? item.name)} updated`, changes: [{ table: "items", op: "patch", id: item.id, patch }] };
  },

  "category.add"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    const name = sectionName(ctx, shop.id, args.name, null);
    const mine = Object.values(ctx.world.categories).filter((c) => c.shopId === shop.id);
    if (mine.length >= 40) fail("A menu can have up to 40 categories.");
    const category: Category = { id: ctx.newId("k"), shopId: shop.id, name, sort: Math.max(0, ...mine.map((c) => c.sort)) + 1 };
    return { shopId: shop.id, kind: "category.added", summary: `${name} added to the menu`, changes: [{ table: "categories", op: "put", id: category.id, row: category }] };
  },

  "category.update"(ctx, args) {
    const category = ctx.world.categories[args.categoryId] ?? fail("This category no longer exists.");
    requireOwner(ctx, category.shopId);
    const name = sectionName(ctx, category.shopId, args.name, category.id);
    if (name === category.name) fail("Nothing changed.");
    return { shopId: category.shopId, kind: "category.updated", summary: `${category.name} renamed to ${name}`, changes: [{ table: "categories", op: "patch", id: category.id, patch: { name } }] };
  },

  "category.order"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    const mine = new Set(Object.values(ctx.world.categories).filter((c) => c.shopId === shop.id).map((c) => c.id));
    const ids = [...new Set(args.ids)].filter((id) => mine.has(id));
    // sections the list left out keep their place after the ones it names
    const rest = [...mine].filter((id) => !ids.includes(id)).sort((a, b) => ctx.world.categories[a].sort - ctx.world.categories[b].sort);
    const changes: Change[] = [...ids, ...rest]
      .map((id, i) => ({ id, sort: i + 1 }))
      .filter(({ id, sort }) => ctx.world.categories[id].sort !== sort)
      .map(({ id, sort }) => ({ table: "categories", op: "patch", id, patch: { sort } }));
    if (!changes.length) fail("Nothing changed.");
    return { shopId: shop.id, kind: "category.ordered", summary: "Menu categories reordered", changes };
  },

  "category.remove"(ctx, args) {
    const category = ctx.world.categories[args.categoryId] ?? fail("This category no longer exists.");
    requireOwner(ctx, category.shopId);
    const items = Object.values(ctx.world.items).filter((i) => i.shopId === category.shopId);
    const own = items.filter((i) => i.categoryId === category.id).length;
    if (own) fail(`${category.name} still has ${own === 1 ? "an item" : `${own} items`}. Move ${own === 1 ? "it" : "them"} to another category first.`);
    const changes: Change[] = [{ table: "categories", op: "del", id: category.id }];
    for (const i of items) if (i.alsoIn?.includes(category.id)) changes.push({ table: "items", op: "patch", id: i.id, patch: { alsoIn: i.alsoIn.filter((k) => k !== category.id) } });
    return { shopId: category.shopId, kind: "category.removed", summary: `${category.name} removed from the menu`, changes };
  },

  "item.remove"(ctx, args) {
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    requireOwner(ctx, item.shopId);
    return { shopId: item.shopId, kind: "item.removed", summary: `${item.name} removed from the menu`, changes: [{ table: "items", op: "del", id: item.id }] };
  },

  "shop.open"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    if (args.open && shop.status === "CLOSED") fail(`${shop.name} closed when its owner deleted their account.`);
    if (args.open && shop.suspended) {
      fail(ctx.actor.role === "owner" ? `VyapaarMate suspended ${shop.name}: ${shop.suspended.reason}. Write to support from Help.` : `${shop.name} is suspended. Lift the suspension first.`);
    }
    return {
      shopId: shop.id,
      kind: "shop.open",
      summary: args.open ? `${shop.name} is open for orders` : `${shop.name} paused new orders`,
      changes: [{ table: "shops", op: "patch", id: shop.id, patch: { open: args.open } }]
    };
  },

  "shop.update"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    // Only the editable fields; anything else in the request (status, plan approval...) is ignored.
    const patch: Partial<Pick<Shop, EditableShopField>> = {};
    for (const key of EDITABLE_SHOP_FIELDS) if (args.patch && key in args.patch) (patch as Record<string, unknown>)[key] = (args.patch as Record<string, unknown>)[key];
    // The plan belongs to billing (server/billing): only the server changes it.
    if (patch.plan !== undefined && ctx.actor.role !== "system") delete patch.plan;
    if (!Object.keys(patch).length) fail("Nothing changed.");
    if (patch.logo !== undefined) patch.logo = patch.logo ? String(patch.logo).slice(0, 80) : null;
    if (patch.cover !== undefined) patch.cover = patch.cover ? String(patch.cover).slice(0, 80) : null;
    if (patch.photos !== undefined) {
      if (!Array.isArray(patch.photos) || patch.photos.length > 8) fail("A shop can show up to 8 photos.");
      patch.photos = patch.photos.map((id) => String(id).slice(0, 80));
    }
    if (patch.name !== undefined && patch.name.trim().length < 2) fail("Shop name is too short.");
    if (patch.phone !== undefined && !phonePattern.test(cleanPhone(patch.phone))) fail("Enter a 10-digit Indian mobile number.");
    if (patch.upi !== undefined && !upiPattern.test(patch.upi.trim())) fail("Enter a UPI ID like yourshop@okaxis.");
    if (patch.fssai?.trim()) {
      const wrong = fssaiError(patch.fssai);
      if (wrong) fail(wrong);
    }
    if (patch.gstin?.trim()) {
      const wrong = gstinError(patch.gstin) ?? gstinPlaceError(patch.gstin, patch.address ?? shop.address);
      if (wrong) fail(wrong);
    }
    if (isFood(shop.kind) && patch.fssai !== undefined && !patch.fssai.trim()) fail("Food businesses must show their FSSAI licence number.");
    // The rate a registered shop's bills charge: 0 under the composition scheme (bill of supply), 5%
    // for most restaurants and shops, 18% for a restaurant in a hotel with rooms over ₹7,500. Without a
    // GSTIN nothing is charged whatever this says (gstRateOf).
    if (patch.gstBps !== undefined && !GST_SHOP_RATES.includes(patch.gstBps)) fail("GST on bills is 0, 5 or 18%.");
    if (patch.prepMinutes !== undefined && (patch.prepMinutes < 5 || patch.prepMinutes > 180)) fail("Preparation time must be between 5 and 180 minutes.");
    if (patch.counterPay !== undefined && !["all", "known", "off"].includes(patch.counterPay)) fail("Choose who can pay at the counter.");
    // The pin decides which customers find the shop (docs/reach.md). Owners fine-tune it; moving it
    // to another area (and its customers) is a new address, which the team checks.
    const team = ctx.actor.role === "admin" || ctx.actor.role === "system";
    const extra: Record<string, unknown> = {};
    if (patch.geo === null && !team) fail("A shop needs its pin, so customers nearby can find it.");
    if (patch.geo) {
      const g = { lat: Math.round(Number(patch.geo.lat) * 1e5) / 1e5, lng: Math.round(Number(patch.geo.lng) * 1e5) / 1e5 };
      if (!inIndia(g)) fail("That place isn't in India. Stand at the shop and try again.");
      const anchor = shop.geoAnchor;
      if (!team && shop.status === "APPROVED" && anchor && distanceKm(anchor, g) > OWNER_MOVE_KM)
        fail(`The pin can move up to ${OWNER_MOVE_KM} km from where the team checked it. Moved to a new address? Ask in Help and the team moves it.`);
      patch.geo = g;
      if (team) extra.geoAnchor = g;
      else if (shop.status === "APPROVED" && !anchor) extra.geoAnchor = g;
    }
    if (patch.reachKm !== undefined && !(Number.isInteger(patch.reachKm) && patch.reachKm >= 1 && patch.reachKm <= MAX_REACH_KM)) fail(`Reach is 1 to ${MAX_REACH_KM} km.`);
    if (patch.counterMax !== undefined && (!Number.isInteger(patch.counterMax) || patch.counterMax < 0 || patch.counterMax > 10_000_000)) fail("Enter an amount up to ₹1,00,000, or 0 for no limit.");
    if (patch.holidays !== undefined) {
      if (!Array.isArray(patch.holidays) || patch.holidays.length > 60) fail("A shop can mark up to 60 holidays.");
      patch.holidays = [...new Set(patch.holidays.map(String).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
    }
    if (patch.hoursSun !== undefined) patch.hoursSun = String(patch.hoursSun).trim().slice(0, 80);
    // Customers need one way to order: pickup, or eat here at a tiffin centre.
    if (patch.pickup !== undefined || patch.dineIn !== undefined) {
      const pickup = patch.pickup ?? shop.pickup ?? true;
      const dineIn = shop.kind === "tiffin" && (patch.dineIn ?? shop.dineIn ?? true);
      if (!isService(shop.kind) && !pickup && !dineIn && !shop.delivery) fail("Keep pickup or eat here on, so customers can order.");
    }
    // An approved shop's name, address and other checked details wait for the team (shop.change).
    const held: Partial<Pick<Shop, CheckedShopField>> = {};
    if (!team && shop.status === "APPROVED")
      for (const key of CHECKED_SHOP_FIELDS) {
        if (!(key in patch)) continue;
        const value = (patch as Record<string, unknown>)[key];
        delete (patch as Record<string, unknown>)[key];
        if (String(value ?? "").trim() !== String(shop[key] ?? "").trim()) (held as Record<string, unknown>)[key] = typeof value === "string" ? value.trim() : value;
      }
    // The name in the shop's language is written from its name, never typed by the owner; the team
    // fixes its spelling when it approves (shop.change).
    if (!team && shop.status === "APPROVED") {
      delete held.local;
      if (held.name) held.local = transliterate(held.name, shop.script ?? "te");
    }
    const asked = Object.keys(held).length > 0;
    if (asked) {
      const before = shop.pendingChange && !shop.pendingChange.declined ? shop.pendingChange.patch : {};
      extra.pendingChange = { patch: { ...before, ...held }, at: ctx.now } satisfies ShopChange;
    }
    if (!Object.keys(patch).length && !asked) fail("Nothing changed.");
    const moved = patch.geo && shop.geo ? distanceKm(shop.geo, patch.geo) : 0;
    const summary = patch.geo
      ? shop.geo
        ? `${shop.name} moved its pin ${moved < 1 ? `${Math.round(moved * 1000)} m` : `${moved.toFixed(1)} km`}`
        : `${shop.name} set its pin`
      : asked
        ? `${shop.name} asked the team to check new details`
        : `${shop.name} details updated`;
    return {
      shopId: shop.id,
      kind: patch.geo ? "shop.pinned" : asked ? "shop.change.asked" : "shop.updated",
      summary,
      changes: [{ table: "shops", op: "patch", id: shop.id, patch: { ...(patch as Record<string, unknown>), ...extra } }]
    };
  },

  "shop.register"(ctx, args) {
    const name = args.name.trim();
    if (name.length < 2) fail("Add your shop's name.");
    if (args.owner.trim().length < 2) fail("Add the owner's name.");
    if (!phonePattern.test(cleanPhone(args.phone))) fail("Enter a 10-digit Indian mobile number.");
    if (!upiPattern.test(args.upi.trim())) fail("Enter a UPI ID like yourshop@okaxis.");
    if (args.legalName.trim().length < 2) fail("Add the legal name on your bank account or GST.");
    if (args.address.trim().length < 10) fail("Add the full shop address customers can visit.");
    if (isFood(args.kind) && !fssaiPattern.test(args.fssai.trim())) fail("Food businesses need a 14-digit FSSAI licence or registration number.");
    if (args.fssai.trim()) {
      const wrong = fssaiError(args.fssai);
      if (wrong) fail(wrong);
    }
    if (args.gstin.trim()) {
      const wrong = gstinError(args.gstin) ?? gstinPlaceError(args.gstin, args.address);
      if (wrong) fail(wrong);
    }
    const geo = args.geo ? { lat: Math.round(Number(args.geo.lat) * 1e5) / 1e5, lng: Math.round(Number(args.geo.lng) * 1e5) / 1e5 } : null;
    if (geo && !inIndia(geo)) fail("That pin isn't in India. Stand at the shop and try again.");
    const reachKm = args.reachKm ?? DEFAULT_REACH_KM;
    if (!(Number.isInteger(reachKm) && reachKm >= 1 && reachKm <= MAX_REACH_KM)) fail(`Reach is 1 to ${MAX_REACH_KM} km.`);
    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const taken = Object.values(ctx.world.shops).some((s) => s.slug === slugBase);
    const shop: Shop = {
      id: ctx.newId("s"),
      slug: taken ? `${slugBase}-${ctx.newId("x").slice(-4).toLowerCase()}` : slugBase,
      name,
      local: args.local.trim(),
      script: args.script,
      kind: args.kind,
      tagline: "",
      area: args.area.trim(),
      city: args.city.trim(),
      state: args.state.trim(),
      phone: cleanPhone(args.phone),
      upi: args.upi.trim(),
      hours: "8:00 am to 9:00 pm",
      open: false,
      status: "PENDING",
      // Every shop starts on Free; the server's billing moves it (Founding 100, payments).
      plan: "FREE",
      owner: args.owner.trim(),
      legalName: args.legalName.trim(),
      address: args.address.trim(),
      gstin: args.gstin.trim().toUpperCase(),
      fssai: args.fssai.trim(),
      gstBps: args.gstin.trim() ? 500 : 0,
      prepMinutes: 20,
      delivery: false,
      deliveryFee: 0,
      createdAt: ctx.now,
      reviewNote: "",
      geo,
      reachKm
    };
    const first: Category = { id: ctx.newId("k"), shopId: shop.id, name: isService(args.kind) ? "Services" : "Menu", sort: 1 };
    return {
      shopId: shop.id,
      kind: "shop.registered",
      summary: `${name} (${args.city.trim()}) asked to join`,
      changes: [
        { table: "shops", op: "put", id: shop.id, row: shop },
        { table: "categories", op: "put", id: first.id, row: first }
      ]
    };
  },

  "shop.review"(ctx, args) {
    if (ctx.actor.role !== "admin" && ctx.actor.role !== "system") fail("Only the VyapaarMate team can review shops.");
    const shop = requireShop(ctx, args.shopId);
    if (shop.status === "CLOSED") fail(`${shop.name} closed when its owner deleted their account.`);
    if (shop.status === args.decision) fail(`${shop.name} is already ${args.decision === "APPROVED" ? "approved" : "rejected"}.`);
    if (args.decision === "REJECTED" && !(args.note ?? "").trim()) fail("Say what the shop needs to fix.");
    // Customers find a shop by its pin: the team checks it against the address before listing.
    if (args.decision === "APPROVED" && !shop.geo) fail("Set the shop's pin first, so customers nearby can find it.");
    const patch: Record<string, unknown> = { status: args.decision, reviewNote: (args.note ?? "").trim(), open: args.decision === "APPROVED" };
    if (args.decision === "APPROVED") patch.geoAnchor = shop.geo;
    return {
      shopId: shop.id,
      kind: `shop.${args.decision.toLowerCase()}`,
      summary: args.decision === "APPROVED" ? `${shop.name} approved and listed` : `${shop.name} sent back: ${(args.note ?? "").trim()}`,
      changes: [{ table: "shops", op: "patch", id: shop.id, patch }]
    };
  },

  "shop.change"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    const team = ctx.actor.role === "admin" || ctx.actor.role === "system";
    const pending = shop.pendingChange && !shop.pendingChange.declined ? shop.pendingChange : fail(`${shop.name} has no change waiting.`);
    if (args.local !== undefined && !team) fail("Only the VyapaarMate team can set the name in a shop's language.");
    if (args.decision === "WITHDRAWN") {
      requireOwner(ctx, shop.id);
      return { shopId: shop.id, kind: "shop.change.withdrawn", summary: `${shop.name} withdrew its asked-for change`, changes: [{ table: "shops", op: "patch", id: shop.id, patch: { pendingChange: null } }] };
    }
    if (!team) fail("Only the VyapaarMate team can approve a change to a shop's details.");
    if (args.at !== undefined && args.at !== pending.at) fail(`${shop.name} changed its request since you opened it. Look at it again.`);
    const spelt = (args.local ?? "").trim();
    if (args.decision === "REJECTED") {
      const note = (args.note ?? "").trim();
      if (!note) fail("Say why, so the shop can fix it.");
      return {
        shopId: shop.id,
        kind: "shop.change.rejected",
        summary: `${shop.name}'s change declined: ${note}`,
        changes: [{ table: "shops", op: "patch", id: shop.id, patch: { pendingChange: { ...pending, declined: true, note } } }]
      };
    }
    return {
      shopId: shop.id,
      kind: "shop.change.approved",
      summary: `${shop.name}'s new details approved`,
      changes: [{ table: "shops", op: "patch", id: shop.id, patch: { ...pending.patch, ...(spelt ? { local: spelt } : {}), pendingChange: null } }]
    };
  },

  "shop.resubmit"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    if (shop.status === "PENDING") fail("This shop is already waiting for review.");
    if (shop.status === "APPROVED") fail("This shop is already approved.");
    const patch: Record<string, unknown> = { status: "PENDING" };
    if (args.legalName !== undefined) {
      if (args.legalName.trim().length < 2) fail("Add the legal name on your bank account or GST.");
      patch.legalName = args.legalName.trim();
    }
    return {
      shopId: shop.id,
      kind: "shop.resubmitted",
      summary: `${shop.name} sent its changes for review`,
      changes: [{ table: "shops", op: "patch", id: shop.id, patch }]
    };
  },

  "offer.active"(ctx, args) {
    const offer = ctx.world.offers[args.offerId] ?? fail("This offer no longer exists.");
    requireOwner(ctx, offer.shopId);
    return {
      shopId: offer.shopId,
      kind: "offer.active",
      summary: `${offer.code} ${args.active ? "switched on" : "switched off"}`,
      changes: [{ table: "offers", op: "patch", id: offer.id, patch: { active: args.active } }]
    };
  },

  "offer.add"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    if (!shopLimits(shop).offers) fail("Offer codes come with Growth and Pro.");
    const code = args.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4,12}$/.test(code)) fail("Use 4 to 12 letters or numbers for the code.");
    const rupees = Math.round(Number(args.rupees ?? 0));
    const percent = Math.round(Number(args.percent ?? 0));
    const minOrder = Math.round(Number(args.minOrder ?? 0));
    if (!(minOrder >= 0)) fail("Enter the minimum order in rupees.");
    if (rupees && percent) fail("Choose a percent or a rupee discount, not both.");
    if (rupees) {
      if (!(rupees >= 100)) fail("Enter at least ₹1 off.");
      if (minOrder > 0 && rupees >= minOrder) fail("The discount must be less than the minimum order.");
    } else if (!(percent >= 1 && percent <= 50)) fail("Choose a discount between 1% and 50%.");
    const starts = args.starts || undefined;
    const ends = args.ends || undefined;
    if ((starts && !DAY_PATTERN.test(starts)) || (ends && !DAY_PATTERN.test(ends))) fail("Choose the days again.");
    if (starts && ends && ends < starts) fail("The end can't be before the start.");
    if (ends && ends < istDay(ctx.now)) fail("The end day has already passed.");
    const perCustomer = Math.round(Number(args.perCustomer ?? 0));
    if (!(perCustomer >= 0 && perCustomer <= 20)) fail("Allow 1 to 20 uses per customer, or no limit.");
    if (Object.values(ctx.world.offers).some((o) => o.shopId === shop.id && o.code === code)) fail(`${code} already exists.`);
    const terms = { percent: rupees ? 0 : percent, ...(rupees ? { rupees } : {}), minOrder };
    const offer: Offer = {
      id: ctx.newId("f"),
      shopId: shop.id,
      code,
      title: args.title.trim().slice(0, 80) || offerWords({ ...terms }, istDay(ctx.now)),
      ...terms,
      active: true,
      uses: 0,
      ...(starts ? { starts } : {}),
      ...(ends ? { ends } : {}),
      ...(perCustomer ? { perCustomer } : {})
    };
    return { shopId: shop.id, kind: "offer.added", summary: `${code} created`, changes: [{ table: "offers", op: "put", id: offer.id, row: offer }] };
  },

  "message.remind"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    if (!shopLimits(shop).campaigns) fail("Reminders to regulars come with Pro.");
    const customer = ctx.world.customers[args.customerId] ?? fail("This customer no longer exists.");
    if (!customer.offers) fail(`${customer.name} has not agreed to get offers on WhatsApp, so the reminder was not sent.`);
    const text = args.text.trim();
    if (text.length < 8) fail("Write a short message first.");
    return {
      shopId: shop.id,
      kind: "message.reminder",
      summary: `Reminder queued for ${customer.name}`,
      changes: [messagePut(ctx, shop.id, customer, null, "reminder", `${shop.name}: ${text}`, "remind")]
    };
  },

  "campaign.send"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    if (!shopLimits(shop).campaigns) fail("WhatsApp campaigns come with Pro.");
    const name = args.name.trim();
    const text = args.text.trim();
    if (name.length < 2) fail("Give the campaign a name with at least 2 letters.");
    if (text.length < 10) fail("Write the offer in a sentence or two.");
    const sendAt = args.sendAt && args.sendAt > ctx.now ? args.sendAt : null;
    if (sendAt && sendAt > ctx.now + 30 * 86_400_000) fail("Schedule it within the next 30 days.");
    if (sendAt && quietHours(sendAt)) fail("Send between 7 am and 9 pm, so no one is woken up.");
    const to = campaignAudience(ctx.world, shop.id, args.audience, ctx.now);
    if (!to.length) fail("No customer in this group has agreed to get offers on WhatsApp yet.");
    if (to.length > CAMPAIGN_MAX) fail(`A campaign can go to ${CAMPAIGN_MAX} customers at most. Choose a smaller group.`);
    const campaignId = ctx.newId("cp");
    const changes: Change[] = to.map((customer) => {
      const put = messagePut(ctx, shop.id, customer, null, "offer", `${shop.name}: ${text}`, `cp_${customer.id}`) as Change & { row: Message };
      put.row = { ...put.row, campaignId, campaignName: name, ...(sendAt ? { sendAt } : {}) };
      return put;
    });
    return { shopId: shop.id, kind: "campaign.sent", summary: `${name}: ${sendAt ? "scheduled" : "sending"} to ${to.length} customer${to.length === 1 ? "" : "s"}`, changes };
  },

  "campaign.cancel"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    const waiting = Object.values(ctx.world.messages).filter((m) => m.shopId === shop.id && m.campaignId === args.campaignId && m.status === "QUEUED");
    if (!waiting.length) fail("This campaign has already gone, so there is nothing to stop.");
    return {
      shopId: shop.id,
      kind: "campaign.cancelled",
      summary: `${waiting[0].campaignName ?? "Campaign"} cancelled, ${waiting.length} not sent`,
      changes: waiting.map((m) => ({ table: "messages" as const, op: "patch" as const, id: m.id, patch: { status: "CANCELLED" } }))
    };
  },

  "message.sent"(ctx, args) {
    const message = ctx.world.messages[args.messageId] ?? fail("This message no longer exists.");
    const shop = requireShop(ctx, message.shopId);
    requireOwner(ctx, shop.id);
    if (message.status !== "FAILED") fail("This WhatsApp update already went.");
    return {
      shopId: shop.id,
      kind: "message.status",
      summary: "WhatsApp update sent from your phone",
      changes: [{ table: "messages", op: "patch", id: message.id, patch: { status: "SENT" } }]
    };
  },

  "ticket.open"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    if (!actsAsCustomer(ctx, shop.id)) fail("Reports come from the customer.");
    if (placedBy(ctx.actor, order) === false) fail("Only the person who placed this order can report it.");
    const subject = String(args.subject ?? "").trim().slice(0, 80);
    if (!subject) fail("Choose what went wrong.");
    const serious = /money|charged|paid|refund|unsafe|sick/i.test(subject);
    const ticket: Ticket = {
      id: ctx.newId("tk"),
      shopId: shop.id,
      from: order.customer,
      subject,
      priority: serious ? "HIGH" : "MEDIUM",
      status: "OPEN",
      at: ctx.now,
      phone: order.phone,
      ...(order.account ? { account: order.account } : {}),
      orderId: order.id,
      detail: String(args.detail ?? "").trim().slice(0, 600)
    };
    return { shopId: shop.id, kind: "ticket.opened", summary: `Problem reported on #${order.token}: ${subject}`, changes: [{ table: "tickets", op: "put", id: ticket.id, row: ticket }] };
  },

  "order.rate"(ctx, args) {
    const order = ctx.world.orders[args.orderId] ?? fail("This order no longer exists.");
    const shop = requireShop(ctx, order.shopId);
    if (!actsAsCustomer(ctx, shop.id)) fail("Ratings come from the customer.");
    if (placedBy(ctx.actor, order) === false) fail("Only the person who placed this order can rate it.");
    if (shop.kind === "clinic") fail("Clinics are never rated.");
    if (order.status !== "DELIVERED") fail("You can rate the order once it is done.");
    const stars = Math.round(Number(args.stars));
    if (!(stars >= 1 && stars <= 5)) fail("Tap a star first.");
    const rating = { stars, tags: (Array.isArray(args.tags) ? args.tags : []).map((t) => String(t).slice(0, 40)).slice(0, 8), note: String(args.note ?? "").trim().slice(0, 400), at: ctx.now };
    return { shopId: shop.id, kind: "order.rated", summary: `#${order.token} rated ${stars} of 5`, changes: [{ table: "orders", op: "patch", id: order.id, patch: { rating } }] };
  },

  "ticket.ask"(ctx, args) {
    const shop = requireShop(ctx, args.shopId);
    requireOwner(ctx, shop.id);
    const name = shop.owner || shop.name;
    const detail = String(args.detail ?? "").trim().slice(0, 1_000);
    // Handed over by Mitra: the chat so far, with Mitra's answers from the rules, not from the device.
    const asked = Array.isArray(args.asked) ? args.asked.slice(-8).map(String) : [];
    // Without a chat, what they wrote still sets how urgent it is and why.
    const chat = asked.length || detail ? handover(asked, "owner", { by: "shop", name }, ctx.now, detail) : null;
    const subject = String(args.subject ?? "").trim().slice(0, 80) || chat?.subject || "";
    if (subject.length < 3) fail("Say in a few words what you need help with.");
    const urgent = /money|payment|paid|refund|upi|not working|down|can't|cannot|stuck|error|crash|login|sign in/i.test(`${subject} ${detail}`);
    const thread: TicketMessage[] = [...(chat?.thread ?? []), ...(detail || !chat ? [{ by: "shop" as const, name, text: detail || subject, at: ctx.now }] : [])];
    const ticket: Ticket = {
      id: ctx.newId("tk"),
      shopId: shop.id,
      from: name,
      subject,
      priority: urgent || chat?.priority === "HIGH" ? "HIGH" : "MEDIUM",
      status: "OPEN",
      at: ctx.now,
      phone: null,
      orderId: null,
      detail,
      thread: thread.slice(-TICKET_THREAD_MAX),
      device: String(args.device ?? "").slice(0, 1_500),
      ...(chat ? { reason: chat.reason } : {}),
      ...(asked.length ? { via: "mitra" as const } : {})
    };
    return { shopId: shop.id, kind: "ticket.asked", summary: `${shop.name} asked support: ${subject}`, changes: [{ table: "tickets", op: "put", id: ticket.id, row: ticket }] };
  },

  "ticket.help"(ctx, args) {
    if (ctx.actor.role !== "customer") fail("This is for customers. Businesses write to support from Help in the console.");
    // Set by the server from the sign-in; on the device the server checks it again.
    const phone = ctx.actor.phone ?? null;
    const account = ctx.actor.account ?? null;
    if (ctx.actor.phone !== undefined && !phone && !account) fail("Sign in first, so support can reply to you.");
    const order = args.orderId ? (ctx.world.orders[args.orderId] ?? fail("This order no longer exists.")) : null;
    if (order && placedBy(ctx.actor, order) === false) fail("Only the person who placed this order can ask about it.");
    const mine = (t: Ticket) => (phone && t.phone === phone) || (account && t.account === account);
    const open = Object.values(ctx.world.tickets).filter((t) => !t.shopId && t.status !== "RESOLVED" && mine(t));
    if (open.length >= 3) fail("You already have 3 open chats with support. Write on one of them in Help");
    const name = String(args.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || "Customer";
    const asked = (Array.isArray(args.asked) ? args.asked : []).slice(-8).map(String);
    const detail = String(args.detail ?? "").trim().slice(0, 1_000);
    const chat = handover(asked, "customer", { by: "customer", name }, ctx.now, detail);
    const thread: TicketMessage[] = [...chat.thread, ...(detail ? [{ by: "customer" as const, name, text: detail, at: ctx.now }] : [])];
    if (!thread.length) fail("Write what you need help with first.");
    const ticket: Ticket = {
      id: ctx.newId("tk"),
      shopId: null,
      from: name,
      subject: chat.subject,
      priority: chat.priority,
      status: "OPEN",
      at: ctx.now,
      phone,
      ...(account ? { account } : {}),
      orderId: order?.id ?? null,
      detail: detail || asked.at(-1) || chat.subject,
      thread: thread.slice(-TICKET_THREAD_MAX),
      via: "mitra",
      reason: chat.reason,
      ...(args.device ? { device: String(args.device).slice(0, 1_500) } : {})
    };
    return { shopId: "platform", kind: "ticket.asked", summary: `${name} asked support: ${chat.subject}`, changes: [{ table: "tickets", op: "put", id: ticket.id, row: ticket }] };
  },

  "ticket.reply"(ctx, args) {
    const ticket = ctx.world.tickets[args.ticketId] ?? fail("This ticket no longer exists.");
    const text = String(args.text ?? "").trim().slice(0, 1_000);
    if (!text) fail("Write a message first.");
    let by: TicketMessage["by"];
    let name: string;
    if (ctx.actor.role === "admin" || ctx.actor.role === "system") {
      by = "team";
      name = "VyapaarMate support";
    } else if (ticket.shopId && ctx.actor.role === "owner" && ctx.actor.shopId === ticket.shopId) {
      by = "shop";
      name = ctx.world.shops[ticket.shopId]?.owner || ticket.from;
    } else if (ctx.actor.phone !== undefined && ((ticket.phone && ctx.actor.phone === ticket.phone) || (ticket.account && ctx.actor.account === ticket.account))) {
      by = "customer";
      name = ticket.from;
    } else if (ticket.phone && ctx.actor.role === "customer" && ctx.actor.phone === undefined) {
      // On the customer's own device the rules run before the server knows the phone; the server checks it.
      by = "customer";
      name = ticket.from;
    } else {
      return fail("Only the team and the people on this ticket can write on it.");
    }
    const thread = [...(ticket.thread ?? []), { by, name, text, at: ctx.now }].slice(-TICKET_THREAD_MAX);
    // A reply from the team waits on the asker; an answer from the asker puts it back in the team's queue.
    const status: Ticket["status"] = by === "team" ? "WAITING" : "OPEN";
    return {
      shopId: ticket.shopId ?? "platform",
      kind: "ticket.replied",
      summary: by === "team" ? `Support replied on "${ticket.subject}"` : `${name} replied on "${ticket.subject}"`,
      changes: [{ table: "tickets", op: "patch", id: ticket.id, patch: { thread, status } }]
    };
  },

  "ticket.status"(ctx, args) {
    if (ctx.actor.role !== "admin" && ctx.actor.role !== "system") fail("Only the VyapaarMate team can update tickets.");
    const ticket = ctx.world.tickets[args.ticketId] ?? fail("This ticket no longer exists.");
    return {
      shopId: ticket.shopId ?? "platform",
      kind: "ticket.status",
      summary: `Ticket "${ticket.subject}" marked ${args.status.toLowerCase()}`,
      changes: [{ table: "tickets", op: "patch", id: ticket.id, patch: { status: args.status } }]
    };
  },

  // ---------- The VyapaarMate team ----------

  "shop.suspend"(ctx, args) {
    requireTeam(ctx);
    const shop = requireShop(ctx, args.shopId);
    if (shop.suspended) fail(`${shop.name} is already suspended.`);
    const reason = said(args.reason, 300);
    if (reason.length < 5) fail("Say why, in a few words. The owner sees it.");
    return {
      shopId: shop.id,
      kind: "shop.suspended",
      summary: `${shop.name} suspended: ${reason}`,
      changes: [{ table: "shops", op: "patch", id: shop.id, patch: { suspended: { at: ctx.now, reason }, open: false } }]
    };
  },

  "shop.unsuspend"(ctx, args) {
    requireTeam(ctx);
    const shop = requireShop(ctx, args.shopId);
    if (!shop.suspended) fail(`${shop.name} isn't suspended.`);
    // It stays closed: the owner opens it again when they are ready.
    return { shopId: shop.id, kind: "shop.unsuspended", summary: `${shop.name}'s suspension lifted`, changes: [{ table: "shops", op: "patch", id: shop.id, patch: { suspended: null } }] };
  },

  "item.hide"(ctx, args) {
    requireTeam(ctx);
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    if (item.hidden) fail(`${item.name} is already off the menu.`);
    const reason = said(args.reason, 200);
    if (reason.length < 3) fail("Say why. The owner sees it.");
    return { shopId: item.shopId, kind: "item.hidden", summary: `${item.name} taken off the menu: ${reason}`, changes: [{ table: "items", op: "patch", id: item.id, patch: { hidden: { at: ctx.now, reason } } }] };
  },

  "item.unhide"(ctx, args) {
    requireTeam(ctx);
    const item = ctx.world.items[args.itemId] ?? fail("This item no longer exists.");
    if (!item.hidden) fail(`${item.name} is on the menu.`);
    return { shopId: item.shopId, kind: "item.unhidden", summary: `${item.name} back on the menu`, changes: [{ table: "items", op: "patch", id: item.id, patch: { hidden: null } }] };
  },

  "ticket.notice"(ctx, args) {
    requireTeam(ctx);
    const shop = requireShop(ctx, args.shopId);
    const subject = said(args.subject, 80);
    if (subject.length < 3) fail("Write a subject.");
    const detail = String(args.detail ?? "").trim().slice(0, 1_000);
    if (detail.length < 3) fail("Write what the business should know or do.");
    const ticket: Ticket = {
      id: ctx.newId("tk"),
      shopId: shop.id,
      from: "VyapaarMate support",
      subject,
      priority: "MEDIUM",
      // It waits on the business's answer.
      status: "WAITING",
      at: ctx.now,
      phone: null,
      orderId: null,
      detail,
      thread: [{ by: "team", name: "VyapaarMate support", text: detail, at: ctx.now }]
    };
    return { shopId: shop.id, kind: "ticket.replied", summary: `Support wrote to ${shop.name}: ${subject}`, changes: [{ table: "tickets", op: "put", id: ticket.id, row: ticket }] };
  },

  "note.add"(ctx, args) {
    const by = requireTeam(ctx);
    const text = String(args.text ?? "").trim().slice(0, 1_000);
    if (!text) fail("Write the note first.");
    const about = args.on === "shop" ? requireShop(ctx, args.ref).name : `"${(ctx.world.tickets[args.ref] ?? fail("This ticket no longer exists.")).subject}"`;
    const note: TeamNote = { id: ctx.newId("nt"), on: args.on, ref: args.ref, text, by, byId: ctx.actor.account ?? null, at: ctx.now };
    return { shopId: "platform", kind: "note.added", summary: `${by} added a note on ${about}`, changes: [{ table: "notes", op: "put", id: note.id, row: note }] };
  },

  "case.assign"(ctx, args) {
    requireTeam(ctx);
    const ticket = ctx.world.tickets[args.ticketId] ?? fail("This ticket no longer exists.");
    const row: Case = { ...caseOf(ctx, ticket.id), assignee: args.assignee || null, at: ctx.now };
    return { shopId: "platform", kind: "case.assigned", summary: `"${ticket.subject}" ${row.assignee ? "assigned" : "unassigned"}`, changes: [{ table: "cases", op: "put", id: ticket.id, row }] };
  },

  "case.ack"(ctx, args) {
    requireTeam(ctx);
    const ticket = ctx.world.tickets[args.ticketId] ?? fail("This ticket no longer exists.");
    const current = caseOf(ctx, ticket.id);
    if (current.ackAt) fail("This complaint is already acknowledged.");
    return { shopId: "platform", kind: "case.acknowledged", summary: `"${ticket.subject}" acknowledged`, changes: [{ table: "cases", op: "put", id: ticket.id, row: { ...current, ackAt: ctx.now, at: ctx.now } }] };
  },

  "case.link"(ctx, args) {
    requireTeam(ctx);
    const ticket = ctx.world.tickets[args.ticketId] ?? fail("This ticket no longer exists.");
    const order = args.orderId ? (ctx.world.orders[args.orderId] ?? fail("This order no longer exists.")) : null;
    const row: Case = { ...caseOf(ctx, ticket.id), orderId: order?.id ?? null, at: ctx.now };
    return {
      shopId: "platform",
      kind: "case.linked",
      summary: order ? `Order #${order.token} linked to "${ticket.subject}"` : `Order unlinked from "${ticket.subject}"`,
      changes: [{ table: "cases", op: "put", id: ticket.id, row }]
    };
  },

  "report.close"(ctx, args) {
    requireTeam(ctx);
    const ticket = ctx.world.tickets[args.ticketId] ?? fail("This report no longer exists.");
    if (ticket.type !== "listing") fail("This isn't a listing report.");
    // Asking the business to fix it waits on them; hiding or keeping the listing ends the report.
    const status: Ticket["status"] = args.outcome === "asked" ? "WAITING" : "RESOLVED";
    const note = said(args.note, 300);
    const word = { hidden: "taken off the menu", kept: "kept as it is", asked: "business asked to fix it" }[args.outcome];
    return {
      shopId: "platform",
      kind: "report.closed",
      summary: `Report "${ticket.subject}": ${word}${note ? `, ${note}` : ""}`,
      changes: [
        { table: "tickets", op: "patch", id: ticket.id, patch: { status } },
        { table: "cases", op: "put", id: ticket.id, row: { ...caseOf(ctx, ticket.id), outcome: args.outcome, at: ctx.now } }
      ]
    };
  },

  "incident.start"(ctx, args) {
    const by = requireTeam(ctx);
    const all = Object.values(ctx.world.incidents);
    const open = all.find((i) => !i.closedAt);
    if (open) fail(`Incident ${open.no} is still open. Close it first.`);
    const title = said(args.title, 120);
    if (title.length < 3) fail("Say what happened, in a few words.");
    const incident: Incident = { id: ctx.newId("in"), no: all.reduce((n, i) => Math.max(n, i.no), 0) + 1, title, startedAt: ctx.now, closedAt: null, steps: INCIDENT_STEPS.map(() => null), note: "", by };
    return { shopId: "platform", kind: "incident.started", summary: `Incident ${incident.no} started: ${title}`, changes: [{ table: "incidents", op: "put", id: incident.id, row: incident }] };
  },

  "incident.step"(ctx, args) {
    requireTeam(ctx);
    const incident = openIncident(ctx, args.incidentId);
    if (!Number.isInteger(args.step) || args.step < 0 || args.step >= INCIDENT_STEPS.length) fail("This step doesn't exist.");
    const steps = INCIDENT_STEPS.map((_, i) => (i === args.step ? (args.done ? ctx.now : null) : (incident.steps[i] ?? null)));
    return {
      shopId: "platform",
      kind: "incident.step",
      summary: `Incident ${incident.no}: ${INCIDENT_STEPS[args.step]} ${args.done ? "done" : "not done"}`,
      changes: [{ table: "incidents", op: "patch", id: incident.id, patch: { steps } }]
    };
  },

  "incident.note"(ctx, args) {
    requireTeam(ctx);
    const incident = openIncident(ctx, args.incidentId);
    const note = String(args.note ?? "").trim().slice(0, 4_000);
    return { shopId: "platform", kind: "incident.note", summary: `Incident ${incident.no} timeline updated`, changes: [{ table: "incidents", op: "patch", id: incident.id, patch: { note } }] };
  },

  "incident.close"(ctx, args) {
    requireTeam(ctx);
    const incident = openIncident(ctx, args.incidentId);
    const note = String(args.note ?? "").trim().slice(0, 4_000);
    if (note.length < 10) fail("Write what happened and what was fixed before closing.");
    return { shopId: "platform", kind: "incident.closed", summary: `Incident ${incident.no} closed`, changes: [{ table: "incidents", op: "patch", id: incident.id, patch: { note, closedAt: ctx.now } }] };
  },

  "switch.set"(ctx, args) {
    const by = requireTeam(ctx);
    if (!["registrations", "offers", "mitra", "orders", "signups"].includes(args.key)) fail("This switch doesn't exist.");
    const note = said(args.note, 200);
    if (args.key === "mitra" && !args.on && note.length < 3) fail("Say why Mitra is paused.");
    const row: Switches = { ...switchesOf(ctx.world), [args.key]: Boolean(args.on), ...(args.key === "mitra" ? { mitraNote: args.on ? "" : note } : {}), at: ctx.now, by };
    const name = { registrations: "New business registrations", offers: "WhatsApp offers", mitra: "Mitra's answers", orders: "Orders and bookings from customers", signups: "New customer accounts" }[args.key];
    return { shopId: "platform", kind: "switch.set", summary: `${name} switched ${args.on ? "on" : "off"}${note ? `: ${note}` : ""}`, changes: [{ table: "settings", op: "put", id: SWITCHES_ID, row }] };
  },

  "coupon.add"(ctx, args) {
    const by = requireTeam(ctx);
    const code = said(args.code, 20).toUpperCase();
    if (!couponPattern.test(code)) fail("Use 4 to 20 capital letters and digits, like GROW3.");
    if (ctx.world.coupons[code]) fail(`${code} already exists.`);
    const value = Math.round(Number(args.value));
    // Something is always paid on a percentage code: for a free plan, give free days.
    if (args.kind === "percent" && !(value >= 1 && value <= 90)) fail("Give a percentage from 1 to 90, or free days for a free plan.");
    if (args.kind === "days" && !(value >= 1 && value <= 366)) fail("Give from 1 to 366 free days.");
    if (args.kind !== "percent" && args.kind !== "days") fail("Choose a percentage off or free days.");
    if (args.plan !== "growth" && args.plan !== "pro") fail("Choose Growth or Pro.");
    const limit = args.limit === null || args.limit === undefined ? null : Math.round(Number(args.limit));
    if (limit !== null && !(limit >= 1 && limit <= 100_000)) fail("Give a limit from 1, or leave it empty for no limit.");
    const ends = args.ends ? String(args.ends) : null;
    if (ends && (!/^\d{4}-\d{2}-\d{2}$/.test(ends) || ends < istDay(ctx.now))) fail("Choose an end date from today on.");
    const coupon: Coupon = { id: code, kind: args.kind, value, plan: args.plan, limit, used: 0, ends, active: true, at: ctx.now, by };
    return { shopId: "platform", kind: "coupon.added", summary: `Coupon ${code} made`, changes: [{ table: "coupons", op: "put", id: code, row: coupon }] };
  },

  "coupon.active"(ctx, args) {
    requireTeam(ctx);
    const coupon = ctx.world.coupons[String(args.code ?? "").toUpperCase()] ?? fail("This coupon no longer exists.");
    if (coupon.active === args.active) fail(`${coupon.id} is already ${args.active ? "on" : "off"}.`);
    return { shopId: "platform", kind: "coupon.active", summary: `Coupon ${coupon.id} switched ${args.active ? "on" : "off"}`, changes: [{ table: "coupons", op: "patch", id: coupon.id, patch: { active: args.active } }] };
  }
};

/** Runs a mutation against a world. Throws MutationError when the rules say no. */
export function runMutation(world: World, mutation: Mutation, actor: Actor, now: number): EventDraft {
  const ctx: MutatorContext = {
    world,
    now,
    actor,
    newId: (prefix, part) => `${prefix}_${mutation.id}${part ? `_${part}` : ""}`
  };
  const mutator = mutators[mutation.name] as Mutator<MutationName>;
  return mutator(ctx, mutation.args);
}
