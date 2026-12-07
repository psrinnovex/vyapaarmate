import type { Payment, SyncEvent, World } from "@shared/sync/model";

/**
 * Which live events ring the counter and which the soundbox reads aloud. Pure functions (tested).
 */

/** The new order an "order.placed" event put, if it should ring: customers' orders only, never this phone's own, a walk-in or a counter sale. */
export function ringingOrder(event: Pick<SyncEvent, "kind" | "shopId" | "by" | "changes">, own: boolean, shopId: string | null, world: World) {
  if (own || !shopId || event.kind !== "order.placed" || event.shopId !== shopId) return null;
  if (event.by.startsWith("owner")) return null;
  const id = event.changes.find((c) => c.table === "orders" && c.op === "put")?.id;
  const order = id ? world.orders[id] : undefined;
  if (!order || order.customer === "Walk-in" || order.status !== "NEW") return null;
  return order;
}

/** Devices that confirm money by themselves: the payment gateway and the server (and the demo's). */
const CONFIRMERS = new Set(["cashfree", "server", "vyapaarmate"]);

/**
 * The payment an event confirmed, if the soundbox reads it: UPI money confirmed by the gateway.
 * A Received tap by staff (on any device) is never read aloud, so nobody can fake one.
 */
export function spokenPayment(event: Pick<SyncEvent, "kind" | "shopId" | "by" | "changes">, own: boolean, shopId: string | null): Payment | null {
  if (own || !shopId || event.kind !== "payment.received" || event.shopId !== shopId || !CONFIRMERS.has(event.by)) return null;
  const put = event.changes.find((c) => c.table === "payments" && c.op === "put");
  const payment = put && put.op === "put" ? (put.row as Payment) : null;
  return payment && payment.method === "UPI" && payment.status === "COMPLETED" ? payment : null;
}

export const LANG_CODE = { Telugu: "te-IN", Hindi: "hi-IN", Kannada: "kn-IN", English: "en-IN" } as const;
export type Lang = keyof typeof LANG_CODE;
export const LANGS = Object.keys(LANG_CODE) as Lang[];

/** "₹240 received", as the soundbox says it in each language. */
export function receivedWords(paise: number, lang: Lang) {
  const rupees = paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100);
  switch (lang) {
    case "Telugu":
      return `${rupees} రూపాయలు అందాయి`;
    case "Hindi":
      return `${rupees} रुपये मिले`;
    case "Kannada":
      return `${rupees} ರೂಪಾಯಿ ಬಂದಿದೆ`;
    default:
      return `${rupees} rupees received`;
  }
}
