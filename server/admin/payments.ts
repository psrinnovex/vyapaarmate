import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import type { Grant } from "@/server/sync/visibility";

/**
 * What the payment gateways told us this week, for the team's Payments page: every stored webhook
 * (our own Cashfree account for plans, each shop's own account for its online orders), whether it was
 * handled, and the shop refunds still in progress. Card or bank details are never stored, only our ids.
 */

export interface GatewayEvent {
  id: string;
  at: number;
  /** "cashfree", "sandbox", or "cashfree:{shopId}" for a shop's own account. */
  gateway: string;
  kind: "payment" | "mandate" | "charge" | "refund";
  status: string;
  amount: number | null;
  shopId: string | null;
  orderId: string | null;
  plan: string | null;
  cycle: string | null;
  /** Handled, waiting (under 5 minutes), or failed (the handler gave up or it waited over 5 minutes). */
  state: "handled" | "waiting" | "failed";
}

export interface RefundOpen {
  id: string;
  shopId: string;
  orderId: string;
  amount: number;
  at: number;
}

const WAIT_MS = 5 * 60 * 1000;

export async function gatewayEvents(grant: Grant) {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
  const rows = await query<{
    id: string;
    provider: string;
    kind: GatewayEvent["kind"];
    payload: { status?: string; amountPaise?: number };
    received_at: Date;
    handled_at: Date | null;
    shop_id: string | null;
    order_id: string | null;
    plan: string | null;
    cycle: string | null;
    total: number | null;
    job: string | null;
  }>(
    `SELECT w.id::text, w.provider, w.kind, w.payload, w.received_at, w.handled_at,
            coalesce(bo.shop_id, op.shop_id, rf.shop_id, nullif(split_part(w.provider, ':', 2), '')) AS shop_id,
            coalesce(op.order_id, rf.order_id) AS order_id, bo.plan, bo.cycle,
            coalesce(bo.total_paise, op.amount_paise, rf.amount_paise) AS total,
            j.status AS job
       FROM vm.webhook w
       LEFT JOIN vm.billing_order bo ON bo.id = w.payload->>'id'
       LEFT JOIN vm.order_payment op ON op.id = w.payload->>'id'
       LEFT JOIN vm.order_payment rf ON rf.refund_ref = w.payload->>'id'
       LEFT JOIN vm.job j ON j.dedupe = 'payments.event:' || w.id
      WHERE w.provider <> 'whatsapp' AND w.received_at > now() - interval '7 days'
      ORDER BY w.received_at DESC
      LIMIT 300`
  );
  const now = Date.now();
  const events: GatewayEvent[] = rows.map((r) => {
    const at = new Date(r.received_at).getTime();
    const state = r.handled_at ? "handled" : r.job === "dead" || now - at > WAIT_MS ? "failed" : "waiting";
    return {
      id: r.id,
      at,
      gateway: r.provider,
      kind: r.kind,
      status: String(r.payload?.status ?? ""),
      amount: r.payload?.amountPaise ?? r.total ?? null,
      shopId: r.shop_id,
      orderId: r.order_id,
      plan: r.plan,
      cycle: r.cycle,
      state
    };
  });
  const refunds = await query<{ id: string; shop_id: string; order_id: string; amount_paise: number; at: Date }>(
    `SELECT id, shop_id, order_id, amount_paise, coalesce(refunded_at, paid_at, created_at) AS at
       FROM vm.order_payment WHERE status = 'refunding' ORDER BY created_at DESC LIMIT 100`
  );
  return {
    events,
    refunds: refunds.map((r): RefundOpen => ({ id: r.id, shopId: r.shop_id, orderId: r.order_id, amount: r.amount_paise, at: new Date(r.at).getTime() }))
  };
}
