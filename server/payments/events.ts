import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { provider, type ProviderEvent } from "./provider";

/**
 * Gateway webhooks: verified, stored once per gateway event (a repeat is a no-op), then handled by a
 * job so a slow handler never makes the gateway retry. Handlers are idempotent too.
 */

export async function receiveWebhook(name: "sandbox" | "cashfree", raw: string, headers: Headers, shopId?: string) {
  const gateway = await provider(name);
  let events: ProviderEvent[];
  if (shopId) {
    // A shop's own Cashfree account: signed with that shop's secret key, about that shop's payments only.
    const { shopKeys } = await import("./orders");
    const keys = await shopKeys(shopId).catch(() => null);
    if (!keys) throw new HttpError(401, "Invalid signature.");
    gateway.verify(raw, headers, keys.secret);
    events = await ownedBy(shopId, gateway.events(parse(raw)));
  } else {
    gateway.verify(raw, headers);
    events = gateway.events(parse(raw));
    // Our own account only pays for plans; a shop's payments never arrive here.
    if (name === "cashfree") events = forPlatform(events);
  }
  await recordWebhook(shopId ? `${name}:${shopId}` : name, raw, events);
  return events.length;
}

function parse(raw: string) {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Invalid body.");
  }
}

/** Plan payments and AutoPay: what our own Cashfree account sends. */
export const forPlatform = (events: ProviderEvent[]) => events.filter((e) => !e.id.startsWith("op_") && !e.id.startsWith("rf_"));

/** Keeps only events about this shop's own order payments and refunds, so one shop's key can't touch another's orders. */
async function ownedBy(shopId: string, events: ProviderEvent[]) {
  const out: ProviderEvent[] = [];
  for (const e of events) {
    const column = e.kind === "payment" && e.id.startsWith("op_") ? "id" : e.kind === "refund" && e.id.startsWith("rf_") ? "refund_ref" : null;
    if (!column) continue;
    const [found] = await query<{ shop_id: string }>(`SELECT shop_id FROM vm.order_payment WHERE ${column} = $1`, [e.id]);
    if (found?.shop_id === shopId) out.push(e);
  }
  return out;
}

export async function recordWebhook(name: string, _raw: string, events: ProviderEvent[]) {
  for (const event of events) {
    const [stored] = await query<{ id: string }>(
      "INSERT INTO vm.webhook (provider, event_id, kind, payload) VALUES ($1, $2, $3, $4) ON CONFLICT (provider, event_id) DO NOTHING RETURNING id",
      [name, event.eventId, event.kind, JSON.stringify(event)]
    );
    if (stored) await enqueue("payments.event", { webhookId: stored.id }, { dedupe: `payments.event:${stored.id}` });
  }
}

/** Job: one gateway event. */
export async function eventJob(payload: { webhookId: string }) {
  const [hook] = await query<{ id: string; payload: ProviderEvent; handled_at: Date | null }>("SELECT id, payload, handled_at FROM vm.webhook WHERE id = $1", [payload.webhookId]);
  if (!hook || hook.handled_at) return;
  await handle(hook.payload);
  await query("UPDATE vm.webhook SET handled_at = now() WHERE id = $1", [hook.id]);
}

export async function handle(event: ProviderEvent) {
  const billing = await import("@/server/billing/service");
  const orders = await import("./orders");
  switch (event.kind) {
    case "payment":
    case "charge":
      if (event.id.startsWith("bo_")) return billing.onPayment(event.id, event.status, event.ref, event.amountPaise);
      if (event.id.startsWith("ft_")) return (await import("@/server/billing/topup")).onTopupPayment(event.id, event.status, event.ref, event.amountPaise);
      if (event.id.startsWith("op_")) return orders.onOrderPayment(event.id, event.status, event.ref, event.amountPaise);
      return;
    case "mandate":
      return billing.onMandate(event.id, event.status, event.ref);
    case "refund":
      if (event.id.startsWith("rf_")) return orders.onRefund(event.id, event.status);
      return;
  }
}
