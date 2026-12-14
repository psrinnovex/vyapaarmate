import { inr, time, ago } from "@shared/sync/format";
import { billKind, fyOf, gstRateOf, IST_OFFSET_MS, istDay, istHour, nextNumber, type Customer, type DayStat, type Item, type Order, type Payment, type Shop, type World } from "@shared/sync/model";

/**
 * Running-the-shop words and sums for the business app (menu, money, customers, offers, reports),
 * as the website's screens/console/parts/* have them. Pure functions, tested in ops.test.ts.
 */

export const DAY = 86_400_000;

// ---------- Money and numbers ----------

/** Rupees typed by a person ("80", "131.25", "₹1,240") to integer paise, or null. */
export function toPaise(text: string): number | null {
  const clean = text.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ""] = clean.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Paise as the rupees a person would type: 8000 -> "80", 13125 -> "131.25". */
export function rupeesText(paise: number) {
  return paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
}

/** Rows to CSV text (quoted, with a byte-order mark so spreadsheet apps read ₹ and Indian names). */
export function csvText(rows: (string | number)[][]) {
  return `\uFEFF${rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n")}`;
}

export const firstName = (name: string) => name.split(" ")[0] || name;

const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
export const dayMonth = (at: number) => shortDay.format(at);

// ---------- Shop rows ----------

export function shopRows(world: World, shopId: string) {
  const items = Object.values(world.items).filter((i) => i.shopId === shopId);
  const orders = Object.values(world.orders).filter((o) => o.shopId === shopId);
  const payments = Object.values(world.payments).filter((p) => p.shopId === shopId);
  const customers = Object.values(world.customers).filter((c) => c.shopId === shopId);
  return { items, orders, payments, customers };
}

export function paidToday(payments: Payment[], now: number) {
  const today = istDay(now);
  return payments.filter((p) => p.status === "COMPLETED" && istDay(p.at) === today);
}

/** Today's orders still waiting for money (not cancelled). */
export function waitingOrders(orders: Order[], now: number) {
  const today = istDay(now);
  return orders.filter((o) => istDay(o.createdAt) === today && o.pay === "PENDING" && o.status !== "CANCELLED");
}

/** B26: today's money in, split by UPI and cash. */
export function moneySums(payments: Payment[], now: number) {
  const paid = paidToday(payments, now).sort((a, b) => b.at - a.at);
  const total = paid.reduce((s, p) => s + p.amount, 0);
  const upi = paid.filter((p) => p.method === "UPI").reduce((s, p) => s + p.amount, 0);
  return { paid, total, upi, cash: total - upi };
}

// ---------- Menu ----------

export type Section = { id: string; name: string; sort: number; local: boolean };

/** Sections in the owner's order, with names and new sections kept on this phone. */
export function sectionsOf(world: World, shopId: string, local: { sectionOrder: string[]; sectionNames: Record<string, string>; newSections: { id: string; name: string }[] }): Section[] {
  // Sections live on the shop (names and order, as customers see them); ones made on this phone
  // before that stay here, at the end, until the owner adds them to the menu.
  const synced = Object.values(world.categories)
    .filter((c) => c.shopId === shopId)
    .map((c) => ({ id: c.id, name: c.name, sort: c.sort, local: false }));
  const extra = local.newSections.map((s, i) => ({ id: s.id, name: local.sectionNames[s.id] ?? s.name, sort: 1000 + i, local: true }));
  return [...synced, ...extra].sort((a, b) => a.sort - b.sort);
}

export const isOut = (item: Pick<Item, "available" | "stock">) => !item.available || item.stock === 0;


export interface ItemForm {
  name: string;
  local: string;
  price: string;
  stock: string;
  hsn: string;
}
export type ItemField = keyof ItemForm;

/** B24's checks, word for word from the web editor. */
export function itemErrors(form: ItemForm, items: Pick<Item, "id" | "name">[], itemId: string | null): Partial<Record<ItemField, string>> {
  const errors: Partial<Record<ItemField, string>> = {};
  const name = form.name.trim();
  if (name.length < 2) errors.name = "Give the item a name customers will recognise";
  else if (name.length > 60) errors.name = "Keep the name under 60 letters";
  else if (items.some((i) => i.id !== itemId && i.name.toLowerCase() === name.toLowerCase())) errors.name = `${name} is already on your menu`;
  if (form.local.trim().length > 60) errors.local = "Keep the name under 60 letters";
  const paise = toPaise(form.price);
  if (!form.price.trim()) errors.price = "Enter a price in rupees, like 80 or 131.25";
  else if (paise === null) errors.price = "Use numbers only, with up to 2 digits after the point";
  else if (paise < 100 || paise > 10_000_000) errors.price = "Enter a price between ₹1 and ₹1,00,000";
  const stock = stockValue(form.stock);
  if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 9999)) errors.stock = "Use a whole number up to 9,999, or leave empty";
  if (form.hsn.trim() && !/^\d{4,8}$/.test(form.hsn.trim())) errors.hsn = "HSN or SAC has 4 to 8 digits";
  return errors;
}

export const stockValue = (text: string) => (text.trim() === "" ? null : Number(text.trim()));

/** "Name in Telugu" etc., from the shop's signboard script. */
export const scriptLanguage = (script: Shop["script"]) => ({ te: "Telugu", kn: "Kannada", hi: "Hindi" })[script] ?? "Telugu";

export function sectionError(name: string, taken: string[]) {
  const clean = name.trim();
  if (clean.length < 2) return "Name the category, like Evening specials";
  if (clean.length > 40) return "Keep it under 40 letters";
  if (taken.some((t) => t.toLowerCase() === clean.toLowerCase())) return `${clean} is already a category`;
  return "";
}

/** Moves one id up or down in a list (B25's reorder). */
export function moveId(ids: string[], id: string, by: number) {
  const at = ids.indexOf(id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  next.splice(at, 1);
  next.splice(to, 0, id);
  return next;
}

// ---------- Payments to check (B28) ----------

export type IssueKind = "wait" | "orphan" | "twice" | "refund";
export interface Issue {
  id: string;
  kind: IssueKind;
  at: number;
  when: string;
  who: string;
  amount: number;
  what: string;
  action: string;
  order?: Order;
  ref?: string;
}

export const ISSUE_KINDS: [IssueKind, string][] = [
  ["wait", "Waiting for a Received tap"],
  ["orphan", "Payment without an order"],
  ["twice", "Paid twice"],
  ["refund", "Refund questions"],
];

/**
 * What doesn't add up between orders and money. Real rows: UPI orders nobody confirmed and refunded
 * payments. The demo also shows the board's two examples (a payment with no order, a double payment)
 * that real data has no source for yet.
 */
export function paymentIssues(world: World, shopId: string, now: number, demo: boolean): Issue[] {
  const { orders, payments } = shopRows(world, shopId);
  const list: Issue[] = [];
  for (const o of waitingOrders(orders, now)) {
    if (o.method !== "UPI") continue;
    list.push({
      id: `wait:${o.id}`,
      kind: "wait",
      at: o.createdAt,
      when: time(o.createdAt),
      who: `${o.customer}, #${o.token}`,
      amount: o.total,
      what: `Order placed ${ago(o.createdAt, now)}; nobody has tapped Received`,
      action: "Check bank and confirm",
      order: o,
    });
  }
  if (demo) {
    list.push({
      id: "orphan:cf-43120",
      kind: "orphan",
      at: now - 49 * 60_000,
      when: time(now - 49 * 60_000),
      who: "Unknown, 98xxx 43120",
      amount: 6000,
      what: "Cashfree payment with no order (Pro)",
      action: "Match to an order",
      ref: "CF4431207712",
    });
    const done = orders.filter((o) => o.status === "DELIVERED" && o.pay === "COMPLETED").sort((a, b) => a.createdAt - b.createdAt)[0];
    if (done)
      list.push({
        id: `twice:${done.id}`,
        kind: "twice",
        at: now - 26 * 3_600_000,
        when: "Yesterday",
        who: `${done.customer}, #${done.token}`,
        amount: done.total,
        what: "Two UPI payments for one order",
        action: "Refund one",
        order: done,
      });
  }
  for (const p of payments) {
    if (p.status !== "REFUNDED") continue;
    list.push({
      id: `refund:${p.id}`,
      kind: "refund",
      at: p.at,
      when: time(p.at),
      who: `${p.payer}, #${p.token}`,
      amount: p.amount,
      what: "Refund marked sent; customer says not received",
      action: "Add UPI ref",
      order: world.orders[p.orderId],
    });
  }
  return list.sort((a, b) => b.at - a.at);
}

export const upiRefPattern = /^\d{12}$/;

// ---------- Bills (B29) ----------

export interface Bill {
  no: string;
  at: number;
  type: "Tax invoice" | "Bill of supply" | "Bill" | "Credit note";
  customer: string;
  amount: number;
  order: Order;
}

export const monthKey = (at: number) => new Date(at + IST_OFFSET_MS).toISOString().slice(0, 7);
const monthLong = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });
const monthOnly = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "long" });

/** This month and the two before it. */
export function billMonths(now: number) {
  const d = new Date(now + IST_OFFSET_MS);
  return [0, 1, 2].map((back) => {
    const at = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 15) - IST_OFFSET_MS;
    return { key: monthKey(at), label: monthLong.format(at), short: monthOnly.format(at) };
  });
}

/** The invoice series: shop initials and the financial year, like SST/26-27/. */
/** The shop's numbering this financial year: the series, and the next bill and credit note numbers. */
export function billNumbers(shop: Pick<Shop, "billSeq" | "creditSeq">, now: number) {
  const fy = fyOf(now);
  return { series: `${fy}/`, next: nextNumber(shop.billSeq, now).no, nextCredit: nextNumber(shop.creditSeq, now, "CN").no, fy };
}

/**
 * Paid bills and credit notes, each with its own stored number from the shop's series (order.billNo,
 * order.creditNo); bills made before numbering began show their order token.
 */
export function billsOf(orders: Order[], payments: Payment[], shop: Pick<Shop, "gstin">): Bill[] {
  const paid = orders.filter((o) => o.pay === "COMPLETED" || o.pay === "REFUNDED").sort((a, b) => a.createdAt - b.createdAt);
  const paidAt = (o: Order) => payments.find((p) => p.orderId === o.id)?.at ?? o.updatedAt;
  const bills: Bill[] = paid.map((o) => ({ no: o.billNo ?? `#${o.token}`, at: paidAt(o), type: billKind(shop, o), customer: o.customer, amount: o.total, order: o }));
  paid.filter((o) => o.pay === "REFUNDED").forEach((o) => bills.push({ no: o.creditNo ?? `CN-${o.billNo ?? o.token}`, at: o.updatedAt, type: "Credit note", customer: o.customer, amount: -o.total, order: o }));
  return bills.sort((a, b) => b.at - a.at);
}

export function gstSummary(bills: Bill[]) {
  const invoices = bills.filter((b) => b.type !== "Credit note");
  const taxable = invoices.reduce((s, b) => s + b.order.subtotal - b.order.discount, 0);
  const gst = invoices.reduce((s, b) => s + b.order.gst, 0);
  const cgst = Math.round(gst / 2);
  const credits = bills.filter((b) => b.type === "Credit note").reduce((s, b) => s - b.amount, 0);
  return { taxable, cgst, sgst: gst - cgst, credits };
}

/** A bill as plain text, to share on WhatsApp or save. */
export function billText(bill: Bill, shop: Shop) {
  const o = bill.order;
  const credit = bill.type === "Credit note";
  const sign = credit ? "−" : "";
  const cgst = Math.round(o.gst / 2);
  const rate = (o.gstBps ?? gstRateOf(shop)) / 200;
  const lines = [
    `${bill.type} ${bill.no}`,
    shop.legalName || shop.name,
    shop.address,
    `${shop.gstin ? `GSTIN ${shop.gstin}` : "Not registered under GST"}${shop.fssai ? `, FSSAI ${shop.fssai}` : ""}`,
    "",
    `Date ${new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(bill.at)}`,
    `Order #${o.token}, ${o.customer}`,
    "",
    ...o.lines.map((l) => `${l.name} ×${l.qty}  ${inr(l.price * l.qty)}`),
    "",
    `Subtotal ${sign}${inr(o.subtotal)}`,
    ...(o.discount > 0 ? [`Discount ${o.offerCode} −${inr(o.discount)}`] : []),
    ...(o.gst > 0 ? [`Taxable value ${sign}${inr(o.subtotal - o.discount)}`, `CGST ${rate}% ${sign}${inr(cgst)}`, `SGST ${rate}% ${sign}${inr(o.gst - cgst)}`] : []),
    ...(o.deliveryFee > 0 ? [`Delivery ${sign}${inr(o.deliveryFee)}`] : []),
    `${credit ? "Refunded" : "Total"} ${sign}${inr(o.total)}`,
    "",
    credit ? `Against ${o.billNo ? `bill ${o.billNo}` : `the bill for order #${o.token}`}.${o.cancelReason ? ` Reason: ${o.cancelReason}.` : ""}` : `Paid by ${o.method === "UPI" ? "UPI" : o.method === "ONLINE" ? "online payment" : "cash"}.`,
  ];
  return lines.filter((l, i) => l !== undefined && !(l === "" && lines[i - 1] === "")).join("\n");
}

// ---------- Customers (B30, B31) ----------

export function lastVisit(at: number, now: number) {
  if (istDay(at) === istDay(now)) return "Today";
  if (istDay(at) === istDay(now - DAY)) return "Yesterday";
  return dayMonth(at);
}

export function consentWords(c: Pick<Customer, "updates" | "offers">) {
  return c.updates && c.offers ? "Updates, offers" : c.updates ? "Updates only" : c.offers ? "Offers only" : "None";
}

export function ordersOf(world: World, customerId: string) {
  return Object.values(world.orders)
    .filter((o) => o.customerId === customerId)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** What a customer usually orders and when. */
export function habits(world: World, c: Customer) {
  const orders = ordersOf(world, c.id).filter((o) => o.status !== "CANCELLED");
  const counts = new Map<string, number>();
  for (const o of orders) for (const l of o.lines) counts.set(l.name, (counts.get(l.name) ?? 0) + l.qty);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const hours = orders.map((o) => istHour(o.createdAt));
  const hour = hours.length ? Math.round(hours.reduce((a, b) => a + b, 0) / hours.length) : null;
  const h12 = (h: number) => `${h % 12 || 12}${h < 12 ? " am" : " pm"}`;
  return { orders, top, usual: hour === null ? null : `${h12(hour).replace(/ (am|pm)/, "")} to ${h12(hour + 1)}` };
}

export function customerStats(customers: Customer[], now: number) {
  return {
    all: customers.length,
    regular: customers.filter((c) => c.orders >= 4 && now - c.lastAt < 30 * DAY).length,
    gone: customers.filter((c) => now - c.lastAt > 42 * DAY).length,
    offers: customers.filter((c) => c.offers).length,
  };
}

export function matchCustomer(c: Pick<Customer, "name" | "phone">, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  return c.name.toLowerCase().includes(q) || (digits.length >= 2 && c.phone.includes(digits));
}

export const DEFAULT_REMINDER = "fresh pesarattu this Sunday morning. Use TIFFIN10 for 10% off.";

// ---------- Offers (B32, B33) ----------

export interface OfferForm {
  code: string;
  kind: number;
  discount: string;
  min: string;
  starts: string;
  ends: string;
  per: string;
}
export type OfferField = keyof OfferForm;

const isoDay = (at: number) => new Date(at + IST_OFFSET_MS).toISOString().slice(0, 10);
export const todayIso = (now: number) => isoDay(now);

/** The coming Saturday (as the web editor starts). */
export function nextSaturday(now: number) {
  const d = new Date(now + IST_OFFSET_MS);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

/** "2026-11-28" -> "28 Nov"; with the weekday "Sat 28 Nov". */
export function isoLabel(iso: string, withDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const at = Date.parse(`${iso}T12:00:00+05:30`);
  const f = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...(withDay ? { weekday: "short" } : {}), day: "numeric", month: "short" });
  return f.format(at).replace(",", "");
}

export function addDays(iso: string, days: number) {
  const at = Date.parse(`${iso}T12:00:00Z`) + days * DAY;
  return new Date(at).toISOString().slice(0, 10);
}

const num = (v: string) => Number(v.replace(/[,\s₹%]/g, ""));

export function offerErrors(form: OfferForm, takenCodes: string[], today: string): Partial<Record<OfferField, string>> {
  const errors: Partial<Record<OfferField, string>> = {};
  const code = form.code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,12}$/.test(code)) errors.code = "Use 4 to 12 letters or numbers, no spaces";
  else if (takenCodes.includes(code)) errors.code = `${code} already exists. Choose another code`;
  const min = num(form.min);
  if (!form.min.trim() || !Number.isFinite(min) || min < 0 || min > 100000) errors.min = "Enter an amount in rupees, up to ₹1,00,000";
  const d = num(form.discount);
  if (form.kind === 1) {
    if (!form.discount.trim() || !Number.isFinite(d) || d < 0 || d > 100000) errors.discount = "Enter an amount in rupees, up to ₹1,00,000";
    else if (d < 1) errors.discount = "Enter at least ₹1";
    else if (d >= min && min > 0) errors.discount = "The discount must be less than the minimum order";
  } else if (!form.discount.trim() || !Number.isFinite(d) || d < 1 || d > 50) errors.discount = "Choose a discount between 1 and 50";
  if (!form.starts) errors.starts = "Choose a start day";
  else if (form.starts < today) errors.starts = "Start today or later";
  if (!form.ends) errors.ends = "Choose an end day";
  else if (form.ends < form.starts) errors.ends = "The end can't be before the start";
  if (!/^\d{1,3}$/.test(form.per.trim()) || Number(form.per) < 1) errors.per = "Enter a whole number, 1 or more";
  return errors;
}

/** The editor's preview line: what the customer pays on a sample order. */
export function offerPreview(form: OfferForm) {
  const rupee = form.kind === 1;
  const disc = num(form.discount) || 0;
  const min = num(form.min) || 0;
  const sample = Math.max(min + 40, 240);
  const pays = rupee ? sample - disc : Math.round(sample * (1 - disc / 100));
  const when = form.starts === form.ends ? `on ${isoLabel(form.starts, true)}` : `from ${isoLabel(form.starts, true)} to ${isoLabel(form.ends, true)}`;
  return {
    headline: `${rupee ? `₹${disc}` : `${disc}%`} off orders over ₹${min} ${when}.`,
    sample,
    pays: Math.max(0, pays),
    title: rupee ? `₹${disc} off orders over ₹${min}` : `${disc}% off orders over ₹${min}`,
    disc,
    min,
  };
}

// ---------- Campaigns (B34, B35) ----------

/** Meta's price for one marketing message in India, in paise (before GST). */
export const PER_MESSAGE = 86;

export function audiences(customers: Customer[], now: number) {
  const ok = customers.filter((c) => c.offers);
  return {
    total: customers.length,
    stopped: customers.length - ok.length,
    everyone: ok,
    regulars: ok.filter((c) => c.orders >= 5),
    away: now ? ok.filter((c) => now - c.lastAt > 21 * DAY) : [],
  };
}

export function campaignErrors(v: { name: string; template: string; words: string; day: string; time: string }, today: string) {
  const errors: Partial<Record<"name" | "words" | "day" | "time", string>> = {};
  if (v.name.trim().length < 2) errors.name = "Enter a name with at least 2 letters";
  if (v.words.trim().length < 10) errors.words = "Write the offer in a sentence or two";
  else if (v.template.includes("waiting")) errors.words = "Choose an approved template first";
  if (!v.day) errors.day = "Choose a day";
  else if (v.day < today) errors.day = "Choose today or a later day";
  const hour = Number(v.time.slice(0, 2));
  if (!/^\d{2}:\d{2}$/.test(v.time)) errors.time = "Choose a time";
  else if (hour < 7 || hour >= 21) errors.time = "Send between 7 am and 9 pm, so no one is woken up";
  return errors;
}

/** "07:30" -> "7:30 am". */
export function clock12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

// ---------- Reports (B36) ----------

export type Period = 0 | 1 | 2;
export interface Point {
  key: string;
  label: string;
  sales: number;
  orders: number;
  hours: number[];
}

const weekdayShort = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });

/**
 * Sales points for the period: Day is today's orders by hour (6 am to 9 pm); Week is the last seven
 * days from the shop's day history; Month is every day in the history, up to 30.
 */
export function reportSeries(world: World, shopId: string, period: Period, now: number) {
  const hist = world.history.filter((d) => d.shopId === shopId).sort((a, b) => a.day.localeCompare(b.day));
  const today = Object.values(world.orders).filter((o) => o.shopId === shopId && o.status !== "CANCELLED" && istDay(o.createdAt) === istDay(now));
  const toPoint = (d: DayStat, label: string): Point => ({ key: d.day, label, sales: d.sales, orders: d.orders, hours: d.hours });
  if (period === 0) {
    const pts: Point[] = Array.from({ length: 16 }, (_, k) => k + 6).map((h) => {
      const os = today.filter((o) => istHour(o.createdAt) === h);
      return { key: String(h), label: String(h > 12 ? h - 12 : h), sales: os.reduce((s, o) => s + o.total, 0), orders: os.length, hours: [] };
    });
    const prev = hist[hist.length - 1];
    return { pts, prev: prev ? { sales: prev.sales, orders: prev.orders } : null, today, hours: Array.from({ length: 24 }, (_, h) => today.filter((o) => istHour(o.createdAt) === h).length) };
  }
  const days = period === 1 ? hist.slice(-7) : hist.slice(-30);
  const pts = days.map((d) => toPoint(d, period === 1 ? weekdayShort.format(Date.parse(`${d.day}T12:00:00+05:30`)) : d.day.slice(8).replace(/^0/, "")));
  const before = period === 1 ? hist.slice(-14, -7) : [];
  const prev = before.length ? { sales: before.reduce((s, d) => s + d.sales, 0), orders: before.reduce((s, d) => s + d.orders, 0) } : null;
  return { pts, prev, today, hours: Array.from({ length: 24 }, (_, h) => pts.reduce((s, p) => s + (p.hours[h] ?? 0), 0)) };
}

/** Top items: today's real mix, scaled to the period's orders for week and month. */
export function topItems(today: Order[], periodOrders: number, period: Period) {
  const mix = new Map<string, { qty: number; amount: number }>();
  for (const o of today)
    for (const l of o.lines) {
      const m = mix.get(l.name) ?? { qty: 0, amount: 0 };
      m.qty += l.qty;
      m.amount += l.qty * l.price;
      mix.set(l.name, m);
    }
  const scale = period === 0 ? 1 : periodOrders / Math.max(1, today.length);
  return [...mix.entries()]
    .map(([name, m]) => ({ name, qty: Math.round(m.qty * scale), amount: Math.round((m.amount * scale) / 100) * 100 }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 4);
}

export const hourLabel = (h: number) => `${h === 12 ? 12 : h % 12} ${h < 12 ? "am" : "pm"}`;

// ---------- Close the day (B37) ----------

export const FIRST_HOUR = 6;
const HOURS = 16;
export const h12 = (h: number) => `${h % 12 || 12}${h < 12 ? " am" : " pm"}`;

export function closeDaySummary(world: World, shopId: string, now: number) {
  const { items, orders, payments } = shopRows(world, shopId);
  const { total, upi } = moneySums(payments, now);
  const kept = orders.filter((o) => istDay(o.createdAt) === istDay(now) && o.status !== "CANCELLED");
  const hours = Array.from({ length: HOURS }, (_, i) => kept.filter((o) => istHour(o.createdAt) === FIRST_HOUR + i).length);
  const max = Math.max(0, ...hours);
  const busy = hours.map((n, i) => (max && n >= max * 0.75 ? i : -1)).filter((i) => i >= 0);
  const counts = new Map<string, number>();
  for (const o of kept) for (const l of o.lines) counts.set(l.name, (counts.get(l.name) ?? 0) + l.qty);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const soldOut = items.filter(isOut).map((i) => i.name);
  const history = world.history.filter((d) => d.shopId === shopId).slice(-7);
  const soldOutDays = history.filter((d) => d.soldOutAt).length;
  const tracked = [...items].filter((i) => i.stock !== null).sort((a, b) => b.sold - a.sold)[0];
  const busyFrom = busy.length ? FIRST_HOUR + busy[0] : null;
  const busyTo = busy.length ? FIRST_HOUR + busy[busy.length - 1] + 1 : null;
  return {
    total,
    upiTotal: upi,
    cash: total - upi,
    orders: kept.length,
    hours,
    max,
    busy,
    busyFrom,
    busyTo,
    top,
    soldOut,
    soldOutDays,
    days: history.length,
    tipItem: tracked?.name ?? top?.[0] ?? null,
  };
}

export function cashWords(counted: number | null, expected: number) {
  if (counted === null) return { tone: "hint" as const, text: `The app expects ${inr(expected)} from cash orders today` };
  if (counted === expected) return { tone: "ok" as const, text: `Matches the ${inr(expected)} the app expected` };
  return { tone: "bad" as const, text: `${inr(Math.abs(counted - expected))} ${counted < expected ? "short of" : "more than"} the ${inr(expected)} the app expected` };
}

// ---------- Notifications (B39) and tips (B38) ----------

export type NoteCat = "orders" | "money" | "account";
export type NoteLink = { to: "order"; id: string } | { to: "money" } | { to: "item"; id: string } | { to: "path"; path: string };
export interface Note {
  id: string;
  cat: NoteCat;
  week: boolean;
  at: number;
  title: string;
  rest?: string;
  sub: string;
  link: NoteLink;
  chip?: ["ok" | "new" | "wait" | "bad", string];
}

/** The owner's alerts from live data. The demo also shows the board's account notes. */
export function buildNotes(world: World, shopId: string, now: number, demo: boolean): Note[] {
  const { items, orders } = shopRows(world, shopId);
  const notes: Note[] = [];
  const dayStart = now - ((now + IST_OFFSET_MS) % DAY);
  if (demo)
    notes.push({
      id: "mitra-plan",
      cat: "account",
      week: false,
      at: dayStart + (5 * 60 + 45) * 60_000,
      title: "Mitra: today's plan is ready",
      sub: "95 to 115 orders expected",
      link: { to: "path", path: "/(business)/mitra" },
      chip: ["ok", "Plan"],
    });
  for (const o of orders) {
    if (istDay(o.createdAt) !== istDay(now)) continue;
    if (o.status === "NEW")
      notes.push({
        id: `new:${o.id}`,
        cat: "orders",
        week: false,
        at: o.createdAt,
        title: `New order #${o.token}`,
        rest: `, ${firstName(o.customer)}, ${inr(o.total)}`,
        sub: "",
        link: { to: "order", id: o.id },
        chip: ["new", "New"],
      });
    if (o.pay === "PENDING" && o.method === "UPI" && o.status !== "CANCELLED")
      notes.push({
        id: `pay:${o.id}`,
        cat: "money",
        week: false,
        at: o.createdAt + 30_000,
        title: `${firstName(o.customer)} is paying ${inr(o.total)} by UPI`,
        sub: "Check your bank app, then tap Received",
        link: { to: "money" },
        chip: ["wait", "Check"],
      });
  }
  for (const i of items) {
    if (i.stock !== null && i.stock <= 5)
      notes.push({
        id: `stock:${i.id}:${i.stock}`,
        cat: "orders",
        week: false,
        at: now - 60_000,
        title: i.stock === 0 ? `${i.name}: sold out` : `${i.name}: ${i.stock} left`,
        sub: i.stock === 0 ? "Customers can't order it now" : "Running low",
        link: { to: "item", id: i.id },
        chip: [i.stock === 0 ? "bad" : "wait", "Stock"],
      });
  }
  if (demo) {
    notes.push({
      id: "weekly",
      cat: "account",
      week: true,
      at: now - 2 * DAY,
      title: "Your weekly report",
      sub: "Sales up ₹4,100 vs last week; 12 regulars to bring back",
      link: { to: "path", path: "/(business)/mitra/week" },
      chip: ["ok", "Report"],
    });
    notes.push({
      id: "fssai",
      cat: "account",
      week: true,
      at: now - 4 * DAY,
      title: "FSSAI expires in 30 days",
      sub: "Renew and upload the new certificate",
      link: { to: "path", path: "/(business)/settings/profile" },
      chip: ["bad", "Due"],
    });
    notes.push({
      id: "pro",
      cat: "account",
      week: true,
      at: now - 5 * DAY,
      title: "Pro free period: 91 days left",
      sub: "We remind you again at 30 days",
      link: { to: "path", path: "/(business)/settings/plan" },
    });
  }
  return notes.sort((a, b) => b.at - a.at);
}

export type TipLink = { to: "menu" } | { to: "whatsapp" } | { to: "campaign" };
export interface Tip {
  id: string;
  title: string;
  why: string;
  label: string;
  link: TipLink;
}

export function buildTips(world: World, shopId: string, now: number): Tip[] {
  const { items, customers } = shopRows(world, shopId);
  const tips: Tip[] = [];
  const history = world.history.filter((d) => d.shopId === shopId);
  const soldOut = history.filter((d) => d.soldOutAt);
  const tracked = items.filter((i) => i.stock !== null).sort((a, b) => b.sold - a.sold)[0];
  if (tracked && soldOut.length)
    tips.push({
      id: "stock",
      title: `Make 10 more ${tracked.name.toLowerCase()} portions on busy days`,
      why: `Why: It sold out by ${soldOut[soldOut.length - 1].soldOutAt} on ${soldOut.length} of the last ${history.length} days.`,
      label: "Raise stock",
      link: { to: "menu" },
    });
  const quiet = customers.filter((c) => !c.updates).length;
  tips.push({
    id: "ready",
    title: "Turn on Ready messages for every order",
    why: `Why: ${quiet || "Some"} customers waited at the counter without a Ready message this week.`,
    label: "Turn on",
    link: { to: "whatsapp" },
  });
  const away = customers.filter((c) => c.offers && now - c.lastAt > 7 * DAY).length;
  if (away)
    tips.push({
      id: "remind",
      title: `Remind ${away} regulars you haven't seen in a week`,
      why: `Why: They agreed to offers. About ₹${away} in WhatsApp costs.`,
      label: "Write a message",
      link: { to: "campaign" },
    });
  return tips;
}
