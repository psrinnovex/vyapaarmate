import { DAY, PLAN_NAMES, type PlanId } from "@/features/billing/plans";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { recordShopAudit } from "@/server/admin/audit";
import { requireTeamAction } from "@/server/admin/roles";
import { provider } from "@/server/payments/provider";
import type { Grant } from "@/server/sync/visibility";
import { creditNote, invoice, longDate, notifyOwner, syncShop, type BillingOrder } from "./service";
import { directAdmin } from "./direct";

const onlyAdmin = (grant: Grant) => {
  if (grant.role !== "admin") throw new HttpError(403, "Only the VyapaarMate team can see this.");
};

/** Every shop's plan, money this month and the latest payments. */
export async function adminBilling(grant: Grant) {
  onlyAdmin(grant);
  const shops = await query<{ shop_id: string; name: string | null; plan: PlanId; cycle: string; status: string; founding: boolean; period_end: Date | null; renewal: string; cancel_at_end: boolean }>(
    `SELECT s.shop_id, r.data->>'name' AS name, s.plan, s.cycle, s.status, s.founding, s.period_end, s.renewal, s.cancel_at_end
       FROM vm.subscription s LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = s.shop_id ORDER BY s.updated_at DESC LIMIT 500`
  );
  const [month] = await query<{ paid: number; count: number }>(
    "SELECT coalesce(sum(total_paise), 0)::int AS paid, count(*)::int AS count FROM vm.billing_order WHERE status = 'paid' AND paid_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'"
  );
  const recent = await query<BillingOrder & { name: string | null; invoice_id: string | null; invoice_number: string | null; refunded: boolean }>(
    `SELECT o.*, r.data->>'name' AS name, i.id AS invoice_id, i.number AS invoice_number,
            EXISTS (SELECT 1 FROM vm.invoice c WHERE c.kind = 'credit' AND c.ref_invoice = i.number) AS refunded
       FROM vm.billing_order o LEFT JOIN vm.row r ON r.tbl = 'shops' AND r.id = o.shop_id LEFT JOIN vm.invoice i ON i.billing_order_id = o.id
      ORDER BY o.created_at DESC LIMIT 50`
  );
  // Monthly recurring revenue, before GST: each paid plan's price per month.
  const mrr = await query<{ mrr: number }>(
    `SELECT coalesce(sum(CASE WHEN o.cycle = 'year' THEN (o.base_paise - o.credit_paise) / 12.0 ELSE o.base_paise - o.credit_paise END), 0)::int AS mrr
       FROM vm.subscription s JOIN LATERAL (SELECT * FROM vm.billing_order b WHERE b.shop_id = s.shop_id AND b.status = 'paid' AND b.kind <> 'addons' ORDER BY b.paid_at DESC LIMIT 1) o ON true
      WHERE s.plan <> 'free' AND s.status <> 'trialing'`
  );
  const count = (plan: PlanId) => shops.filter((s) => s.plan === plan && s.status !== "trialing").length;
  return {
    totals: { free: count("free"), growth: count("growth"), pro: count("pro"), founding: shops.filter((s) => s.founding && s.status === "trialing").length, pastDue: shops.filter((s) => s.status === "past_due").length },
    mrr: mrr[0]?.mrr ?? 0,
    thisMonth: month,
    shops: shops.map((s) => ({ shopId: s.shop_id, name: s.name ?? s.shop_id, plan: PLAN_NAMES[s.plan], cycle: s.cycle, status: s.status, founding: s.founding, periodEnd: s.period_end ? new Date(s.period_end).getTime() : null, renewal: s.renewal, cancelAtEnd: s.cancel_at_end })),
    payments: recent.map((o) => ({ id: o.id, shopId: o.shop_id, shop: o.name ?? o.shop_id, kind: o.kind, plan: PLAN_NAMES[o.plan], total: o.total_paise, method: o.method, via: o.provider === "manual" ? ((o as unknown as { received_via: string | null }).received_via ?? "manual") : null, ref: o.payment_ref, status: o.status, failure: o.failure, at: new Date(o.paid_at ?? o.created_at).getTime(), invoiceId: o.invoice_id, invoice: o.invoice_number, refunded: o.refunded, test: o.provider === "sandbox" })),
    direct: await directAdmin()
  };
}

/** A plan without payment until a date: a pilot or a goodwill month. Logged on the shop. */
export async function adminGrant(grant: Grant, input: { shopId: string; plan: PlanId; days: number; reason: string }) {
  requireTeamAction(grant, "billing.grant");
  const [shop] = await query("SELECT 1 FROM vm.row WHERE tbl = 'shops' AND id = $1", [input.shopId]);
  if (!shop) throw new HttpError(404, "No such business.");
  const end = Date.now() + input.days * DAY;
  await query("INSERT INTO vm.subscription (shop_id) VALUES ($1) ON CONFLICT DO NOTHING", [input.shopId]);
  if (input.plan === "free") {
    await query("UPDATE vm.subscription SET plan = 'free', status = 'active', period_start = now(), period_end = NULL, next_plan = NULL, cancel_at_end = false, updated_at = now() WHERE shop_id = $1", [input.shopId]);
  } else {
    await query(
      "UPDATE vm.subscription SET plan = $2, cycle = 'month', status = 'trialing', period_start = now(), period_end = to_timestamp($3/1000.0), next_plan = NULL, cancel_at_end = false, reminded = '[]', updated_at = now() WHERE shop_id = $1",
      [input.shopId, input.plan, end]
    );
  }
  console.log(`[billing] ${grant.accountId} gave ${input.shopId} ${input.plan} for ${input.days} days: ${input.reason}`);
  await recordShopAudit(grant, "billing", input.plan === "free" ? `Moved to Free: ${input.reason.trim().slice(0, 120)}` : `Gave ${PLAN_NAMES[input.plan]} free for ${input.days} days: ${input.reason.trim().slice(0, 120)}`, input.shopId);
  await syncShop(input.shopId);
  if (input.plan !== "free") await notifyOwner(input.shopId, `${PLAN_NAMES[input.plan]} on us until ${longDate(end)}`, "No payment is needed for this time. After it you move to Free unless you choose a plan.");
  return { ok: true };
}

/** A credit note against the invoice and, when paid online, the money back through the gateway. */
export async function adminRefund(grant: Grant, invoiceId: string, reason: string) {
  requireTeamAction(grant, "billing.refund");
  const original = await invoice(invoiceId);
  if (!original) throw new HttpError(404, "No such invoice.");
  const note = await creditNote(grant, invoiceId, reason);
  let refund: string | null = null;
  if (original.billing_order_id) {
    const [order] = await query<BillingOrder>("SELECT * FROM vm.billing_order WHERE id = $1", [original.billing_order_id]);
    if (order?.status === "paid" && order.provider !== "manual") {
      const refundId = `rf_${order.id.slice(3)}`;
      await (await provider(order.provider as "sandbox" | "cashfree")).refund({ paymentId: order.id, refundId, amountPaise: order.total_paise, reason });
      refund = refundId;
    }
  }
  return { creditNote: note, refund };
}
