import { inr } from "@/features/sync/format";
import { placeOfSupply } from "@/server/billing/gst";
import { billKind, gstRateOf, isService, type Order, type Payment, type Shop } from "@/features/sync/model";

/**
 * What gets printed, as plain lines, whatever the printer: a 58 mm or 80 mm thermal receipt
 * printer, an office printer on A4, or Save as PDF. The same document becomes HTML for the
 * browser's print (features/print/html) or a picture for a thermal printer's ESC/POS commands
 * (features/print/escpos), so a bill in Telugu or Hindi prints the same everywhere.
 */

export type Paper = "58" | "80" | "a4";

export type PrintLine =
  | { t: "text"; text: string; align?: "left" | "center" | "right"; size?: 1 | 2 | 3; bold?: boolean; lang?: string; muted?: boolean }
  | { t: "row"; left: string; right: string; bold?: boolean; size?: 1 | 2 }
  | { t: "items"; rows: { name: string; qty: number; rate: string; amount: string; note?: string }[]; prices: boolean }
  | { t: "rule"; heavy?: boolean }
  | { t: "gap"; size?: number }
  | { t: "qr"; value: string; caption?: string };

export interface PrintDoc {
  /** Shown as the tab or PDF file name. */
  title: string;
  lines: PrintLine[];
  /** Copies to print (thermal printers repeat the job). */
  copies?: number;
}

const IST = "Asia/Kolkata";
const stampFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const dayFmt = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "long", year: "numeric" });
export const stamp = (at: number) => stampFmt.format(at).replace("am", "AM").replace("pm", "PM");
export const longDay = (at: number) => dayFmt.format(at);

// ---------------------------------------------------------------- amount in words (Indian numbering)

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function below1000(n: number): string {
  const parts: string[] = [];
  if (n >= 100) parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
  const r = n % 100;
  if (r) parts.push(r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? `-${ONES[r % 10]}` : ""}`);
  return parts.join(" ");
}

/** "One lakh twenty thousand three hundred rupees and fifty paise". */
export function amountInWords(paise: number): string {
  const abs = Math.abs(Math.round(paise));
  let rupees = Math.floor(abs / 100);
  const p = abs % 100;
  if (!rupees && !p) return "Zero rupees";
  const parts: string[] = [];
  const crore = Math.floor(rupees / 10_000_000);
  rupees %= 10_000_000;
  const lakh = Math.floor(rupees / 100_000);
  rupees %= 100_000;
  const thousand = Math.floor(rupees / 1000);
  rupees %= 1000;
  if (crore) parts.push(`${crore >= 1000 ? amountInWords(crore * 100).replace(/ rupees$/, "") : below1000(crore)} crore`);
  if (lakh) parts.push(`${below1000(lakh)} lakh`);
  if (thousand) parts.push(`${below1000(thousand)} thousand`);
  if (rupees) parts.push(below1000(rupees));
  let words = parts.length ? `${parts.join(" ")} rupees` : "";
  if (p) words += `${words ? " and " : ""}${below1000(p)} paise`;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---------------------------------------------------------------- shop bills

export interface BillOptions {
  paper: Paper;
  /** The thank-you line at the bottom, set in Printer and bills. */
  footer?: string;
  /** A UPI QR for the amount when the bill is not paid yet. */
  payQr?: boolean;
  payment?: Payment | null;
  /** Print "Duplicate" on a reprint. */
  duplicate?: boolean;
  /**
   * The server has not saved this bill yet (offline, or just made), so its number on this device
   * is only a guess that another counter may also have used. Printed without it.
   */
  unconfirmed?: boolean;
}

const typeLabel = (shop: Shop, order: Order) =>
  order.type === "DELIVERY" ? "Delivery" : order.type === "DINE_IN" ? "Eat here" : order.type === "SERVICE_AT_LOCATION" ? (isService(shop.kind) ? "At the shop" : "At your place") : "Takeaway";

/** The upi://pay link for an amount, the same one customers scan at the counter. */
export function upiPayLink(shop: Pick<Shop, "upi" | "name">, paise: number, note: string, ref?: string) {
  const params = new URLSearchParams({ pa: shop.upi, pn: shop.name, am: (paise / 100).toFixed(2), cu: "INR", tn: note });
  if (ref) params.set("tr", ref);
  return `upi://pay?${params.toString()}`;
}

/** A tax invoice or bill of supply for an order: thermal or A4. */
export function shopBill(order: Order, shop: Shop, opts: BillOptions): PrintDoc {
  const lines: PrintLine[] = [];
  const a4 = opts.paper === "a4";
  if (shop.local) lines.push({ t: "text", text: shop.local, align: "center", size: 2, bold: true, lang: shop.script });
  lines.push({ t: "text", text: shop.name, align: "center", size: shop.local ? 1 : 2, bold: true });
  const place = [shop.address, shop.area && !shop.address?.includes(shop.area) ? shop.area : "", shop.city && !shop.address?.includes(shop.city) ? shop.city : ""].filter(Boolean).join(", ");
  if (place) lines.push({ t: "text", text: place, align: "center", muted: true });
  if (shop.phone) lines.push({ t: "text", text: `Phone ${shop.phone}`, align: "center", muted: true });
  if (shop.gstin) lines.push({ t: "text", text: `GSTIN ${shop.gstin}`, align: "center", muted: true });
  if (shop.fssai) lines.push({ t: "text", text: `FSSAI ${shop.fssai}`, align: "center", muted: true });
  lines.push({ t: "rule" });
  const kind = billKind(shop, order);
  lines.push({ t: "text", text: `${kind}${order.pay === "REFUNDED" && order.creditNo ? `, refunded by credit note ${order.creditNo}` : ""}${opts.duplicate ? ", duplicate" : ""}`, align: "center", bold: true });
  lines.push({ t: "row", left: `${isService(shop.kind) ? "Booking" : "Order"} #${order.token}`, right: typeLabel(shop, order), bold: true, size: a4 ? 1 : 2 });
  // The bill's own serial number (GST rule 46), only once the server has given it; bills made before numbering show their order code.
  const noLabel = `${kind === "Tax invoice" ? "Invoice" : "Bill"} no.`;
  lines.push({ t: "row", left: stamp(order.createdAt), right: opts.unconfirmed ? `${noLabel} once online` : order.billNo ? `${noLabel} ${order.billNo}` : `No. ${order.publicToken.slice(0, 8).toUpperCase()}` });
  if (opts.unconfirmed) lines.push({ t: "text", text: "Reprint from Orders for the numbered bill", muted: true });
  const supply = shop.gstin ? placeOfSupply(shop.gstin.slice(0, 2)) : null;
  if (supply) lines.push({ t: "text", text: `Place of supply: ${supply}`, muted: true });
  const who = [order.customer && order.customer !== "Walk-in" ? order.customer : "", order.phone ? `+91 ${order.phone.slice(0, 5)} ${order.phone.slice(5)}` : ""].filter(Boolean).join(", ");
  if (who) lines.push({ t: "text", text: `Customer: ${who}` });
  lines.push({ t: "rule" });
  lines.push({ t: "items", prices: true, rows: order.lines.map((l) => ({ name: l.name, qty: l.qty, rate: inr(l.price), amount: inr(l.price * l.qty) })) });
  lines.push({ t: "rule" });
  lines.push({ t: "row", left: "Item total", right: inr(order.subtotal) });
  if (order.discount > 0) lines.push({ t: "row", left: `Discount${order.offerCode ? ` (${order.offerCode})` : ""}`, right: `-${inr(order.discount)}` });
  if (order.gst > 0) {
    // CGST and SGST are half each; the rate is the one the bill was made at.
    const half = Math.round(order.gst / 2);
    const rate = (order.gstBps ?? gstRateOf(shop)) / 200;
    lines.push({ t: "row", left: "Taxable value", right: inr(order.subtotal - order.discount) });
    lines.push({ t: "row", left: `CGST ${rate}%`, right: inr(half) });
    lines.push({ t: "row", left: `SGST ${rate}%`, right: inr(order.gst - half) });
  }
  if (order.deliveryFee > 0) lines.push({ t: "row", left: "Delivery", right: inr(order.deliveryFee) });
  if ((order.platformFee ?? 0) > 0) lines.push({ t: "row", left: "VyapaarMate handling fee, not the shop's sale", right: inr(order.platformFee ?? 0) });
  lines.push({ t: "rule", heavy: true });
  lines.push({ t: "row", left: "Total", right: inr(order.total), bold: true, size: 2 });
  if (a4) lines.push({ t: "text", text: amountInWords(order.total), muted: true });
  lines.push({ t: "gap" });
  if (order.pay === "COMPLETED") {
    const by = order.method === "UPI" ? "UPI" : order.method === "ONLINE" ? "online payment" : "cash";
    lines.push({ t: "text", text: `Paid by ${by}${opts.payment?.ref && order.method !== "CASH" && /^\w{8,}$/.test(opts.payment.ref) ? `, ref ${opts.payment.ref}` : ""}`, bold: true });
  } else if (order.pay === "REFUNDED") {
    lines.push({ t: "text", text: "Refunded", bold: true });
  } else if (order.status !== "CANCELLED") {
    lines.push({ t: "text", text: "Not paid yet", bold: true });
    if (opts.payQr && shop.upi) {
      lines.push({ t: "qr", value: upiPayLink(shop, order.total, `Bill ${order.token} at ${shop.name}`, order.publicToken), caption: `Scan to pay ${inr(order.total)} to ${shop.upi}` });
    }
  }
  if (order.note) lines.push({ t: "text", text: `Note: ${order.note}`, muted: true });
  lines.push({ t: "gap" });
  lines.push({ t: "text", text: opts.footer?.trim() || "Thank you, visit again", align: "center" });
  lines.push({ t: "text", text: "Billed with VyapaarMate", align: "center", muted: true });
  return { title: `Bill ${order.token} ${shop.name}`, lines };
}

/** The kitchen's copy: token, what to make and notes, large; no prices. */
export function kitchenTicket(order: Order, shop: Shop, opts: { reprint?: boolean } = {}): PrintDoc {
  const lines: PrintLine[] = [
    { t: "text", text: `${isService(shop.kind) ? "Service" : "Kitchen"} ticket${opts.reprint ? ", again" : ""}`, align: "center", bold: true },
    { t: "text", text: `#${order.token}`, align: "center", size: 3, bold: true },
    { t: "row", left: typeLabel(shop, order), right: stamp(order.createdAt).split(", ").pop() ?? "", bold: true, size: 2 },
    { t: "rule", heavy: true },
    { t: "items", prices: false, rows: order.lines.map((l) => ({ name: l.name, qty: l.qty, rate: "", amount: "" })) },
    { t: "rule", heavy: true }
  ];
  if (order.note) lines.push({ t: "text", text: order.note, bold: true, size: 2 });
  if (order.slot) lines.push({ t: "text", text: `For ${stamp(order.slot)}`, bold: true });
  lines.push({ t: "text", text: order.customer || "Walk-in", muted: true });
  return { title: `Ticket ${order.token}`, lines };
}

/** The day's totals for the close-of-day sheet. */
export function daySummary(shop: Shop, day: { label: string; orders: number; total: number; upi: number; cash: number; online: number; unpaid: number; cancelled: number; items: { name: string; qty: number }[] }): PrintDoc {
  const lines: PrintLine[] = [
    { t: "text", text: shop.name, align: "center", bold: true, size: 2 },
    { t: "text", text: `Day summary, ${day.label}`, align: "center" },
    { t: "rule" },
    { t: "row", left: "Orders and bills", right: String(day.orders) },
    { t: "row", left: "UPI", right: inr(day.upi) },
    { t: "row", left: "Cash", right: inr(day.cash) },
    ...(day.online ? [{ t: "row" as const, left: "Online", right: inr(day.online) }] : []),
    { t: "row", left: "Still to collect", right: inr(day.unpaid) },
    { t: "row", left: "Cancelled", right: String(day.cancelled) },
    { t: "rule", heavy: true },
    { t: "row", left: "Total sales", right: inr(day.total), bold: true, size: 2 },
    { t: "rule" },
    { t: "items", prices: false, rows: day.items.slice(0, 40).map((i) => ({ name: i.name, qty: i.qty, rate: "", amount: "" })) },
    { t: "gap" },
    { t: "text", text: `Printed ${stamp(Date.now())}`, align: "center", muted: true }
  ];
  return { title: `Day summary ${day.label}`, lines };
}

// ---------------------------------------------------------------- VyapaarMate plan payments

/** The receipt a team member hands over (or sends) after recording a plan payment. */
export function planReceipt(r: { number: string; shop: string; amount: number; via: string; ref: string; plan: string; cycle: string; periods: number; from: number; to: number; receivedAt: number; payee: string }): PrintDoc {
  const lines: PrintLine[] = [
    { t: "text", text: r.payee || "VyapaarMate", size: 2, bold: true },
    { t: "text", text: "Payment receipt", bold: true },
    { t: "rule" },
    { t: "row", left: "Receipt for invoice", right: r.number },
    { t: "row", left: "Received on", right: longDay(r.receivedAt) },
    { t: "row", left: "From", right: r.shop },
    { t: "row", left: "For", right: `${r.plan === "pro" ? "Pro" : "Growth"} plan, ${r.periods} ${r.cycle}${r.periods > 1 ? "s" : ""}` },
    { t: "row", left: "Plan paid", right: `${longDay(r.from)} to ${longDay(r.to)}` },
    { t: "row", left: "Paid by", right: `${r.via}${r.ref ? `, ${r.ref}` : ""}` },
    { t: "rule", heavy: true },
    { t: "row", left: "Amount received", right: inr(r.amount), bold: true, size: 2 },
    { t: "text", text: amountInWords(r.amount), muted: true },
    { t: "gap" },
    { t: "text", text: "The GST invoice is in Plan and billing in the VyapaarMate app", muted: true }
  ];
  return { title: `Receipt ${r.number}`, lines };
}
