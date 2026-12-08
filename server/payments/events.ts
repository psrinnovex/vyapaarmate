import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { provider, type ProviderEvent } from "./provider";

/**
 * Gateway webhooks: verified, stored once per gateway event (a repeat is a no-op), then handled by a
 * job so a slow handler never makes the gateway retry. Handlers are idempotent too.
 */

export async function receiveWebhook(name: "sandbox" | "cashfree", raw: string, headers: Headers) {
  const gateway = await provider(name);
  gateway.verify(raw, headers);
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Invalid body.");
  }
  const events = gateway.events(payload);
  await recordWebhook(name, raw, events);
  return events.length;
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
      if (event.id.startsWith("op_")) return orders.onOrderPayment(event.id, event.status, event.ref, event.amountPaise);
      return;
    case "mandate":
      return billing.onMandate(event.id, event.status, event.ref);
    case "refund":
      if (event.id.startsWith("rf_")) return orders.onRefund(event.id, event.status);
      return;
    case "merchant":
      return orders.onMerchant(event.id, event.status, event.ref);
  }
}
