import type { Order, Paise } from "@/features/sync/model";

/**
 * Payment alerts from the shop's own UPI or bank apps ("Rs 110.25 received from Ravi, UPI Ref
 * 412345678901"): read from a pasted message on the web, or from the phone's notifications in the
 * Android app. The money goes straight to the shop's UPI ID, so these alerts are how the system
 * learns a payment arrived without a payment gateway or any fee.
 */

export interface PayAlert {
  amount: Paise;
  /** The 12-digit UPI reference when the alert carries one. */
  ref: string | null;
  /** Payer name or UPI ID when the alert shows it. */
  from: string | null;
  text: string;
}

const MONEY = /(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;
const CREDIT = /\b(received|credited|credit(?:ed)? to|paid you|sent you|deposited|added to)\b/i;
const DEBIT = /\b(debited|sent to|paid to|spent|withdrawn|purchase|you paid|payment of .* to|transferred to|request(?:ed)?|collect|failed|declined|reversed|refund)\b/i;
const UTR = /\b(?:utr|rrn|ref(?:erence)?(?:\s*(?:no|number|id))?|upi\s*ref(?:\s*no)?|txn(?:\s*id)?)[\s:.#-]*([0-9]{12})\b/i;
const BARE12 = /\b([0-9]{12})\b/;
const FROM = /\bfrom\s+(.{2,60}?)(?=\s+(?:on|via|by|upi|ref|to|in|at|for|a\/c)\b|[,;(]|\.\s|\.$|$)/i;

/** The credit in a payment alert, or null when the text is not money coming in. */
export function parseAlert(text: string): PayAlert | null {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 600) return null;
  const money = MONEY.exec(clean);
  if (!money) return null;
  // "Received" must be there, and words of money going out must not be.
  if (!CREDIT.test(clean) || DEBIT.test(clean.replace(CREDIT, ""))) return null;
  const amount = Math.round(Number(money[1].replace(/,/g, "")) * 100);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return null;
  const ref = UTR.exec(clean)?.[1] ?? BARE12.exec(clean.replace(money[0], ""))?.[1] ?? null;
  const from = FROM.exec(clean)?.[1]?.trim() ?? null;
  return { amount, ref, from, text: clean };
}

export type AlertMatch = { kind: "one"; order: Order } | { kind: "many"; orders: Order[] } | { kind: "none" };

/**
 * The unpaid order an alert pays for: the same UPI reference a customer sent wins; otherwise the
 * one unpaid UPI order of that exact amount from the last two hours. Two orders of the same amount
 * are never guessed between: the shop picks.
 */
export function matchAlert(alert: PayAlert, orders: Order[], now: number): AlertMatch {
  const open = orders.filter((o) => o.pay === "PENDING" && o.status !== "CANCELLED" && o.total === alert.amount);
  if (alert.ref) {
    const byRef = open.filter((o) => o.claim?.ref === alert.ref);
    if (byRef.length === 1) return { kind: "one", order: byRef[0] };
  }
  const recent = open.filter((o) => now - o.createdAt < 2 * 60 * 60_000);
  const claimed = recent.filter((o) => o.claim?.open);
  if (claimed.length === 1) return { kind: "one", order: claimed[0] };
  if (claimed.length > 1) return { kind: "many", orders: claimed.sort((a, b) => a.createdAt - b.createdAt) };
  const upi = recent.filter((o) => o.method === "UPI");
  if (upi.length === 1) return { kind: "one", order: upi[0] };
  if (upi.length > 1) return { kind: "many", orders: upi.sort((a, b) => a.createdAt - b.createdAt) };
  if (recent.length === 1) return { kind: "one", order: recent[0] };
  if (recent.length > 1) return { kind: "many", orders: recent.sort((a, b) => a.createdAt - b.createdAt) };
  return { kind: "none" };
}
