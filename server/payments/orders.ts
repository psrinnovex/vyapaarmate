import { randomBytes } from "node:crypto";
import { CHECKOUT_MINUTES } from "@/features/billing/plans";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { commitSystem } from "@/server/sync/service";
import type { Grant } from "@/server/sync/visibility";
import { appUrl, assertPaymentsOpen, provider, providerName, type Launch } from "./provider";

/**
 * The Pro auto-confirm lane (docs/strategy/money-flow.md): a shop with its own gateway account takes
 * its customers' order payments there. The money settles to the shop, never to us. A paid order is
 * marked "Paid, verified" by the gateway's webhook; a cancelled one is refunded automatically.
 */

const newId = (prefix: string) => `${prefix}_${randomBytes(8).toString("hex")}`;

interface OrderRow {
  id: string;
  shopId: string;
  token: number;
  total: number;
  pay: string;
  status: string;
  customerId: string;
  customer: string;
  phone: string;
  publicToken?: string;
}

interface OrderPayment {
  id: string;
  shop_id: string;
  order_id: string;
  amount_paise: number;
  provider: string;
  provider_ref: string | null;
  status: "created" | "paid" | "failed" | "expired" | "refunding" | "refunded";
  payment_ref: string | null;
  refund_ref: string | null;
}

async function row<T>(table: string, id: string) {
  const [found] = await query<{ data: T }>("SELECT data FROM vm.row WHERE tbl = $1 AND id = $2", [table, id]);
  return found?.data ?? null;
}

async function account(shopId: string) {
  const [found] = await query<{ provider: string; merchant_ref: string | null; status: string }>("SELECT provider, merchant_ref, status FROM vm.gateway_account WHERE shop_id = $1", [shopId]);
  return found ?? null;
}

/** Customers pay through the shop's gateway only when the shop is on Pro with an active account. */
export async function autoConfirmOn(shopId: string) {
  const [sub] = await query<{ plan: string }>("SELECT plan FROM vm.subscription WHERE shop_id = $1", [shopId]);
  const gateway = await account(shopId);
  return sub?.plan === "pro" && gateway?.status === "active" && Boolean(gateway.merchant_ref);
}

function canPay(grant: Grant, order: OrderRow, key?: string | null) {
  if (grant.role === "admin") return true;
  if ((grant.role === "owner" || grant.role === "staff") && grant.shopId === order.shopId) return true;
  if (grant.phone && grant.phone === order.phone) return true;
  return Boolean(key && order.publicToken && key === order.publicToken);
}

export async function startOrderPayment(grant: Grant, input: { orderId: string; key?: string | null; returnTo?: string }): Promise<{ id: string; url: string; launch: Launch }> {
  assertPaymentsOpen();
  const order = await row<OrderRow>("orders", input.orderId);
  if (!order || !canPay(grant, order, input.key)) throw new HttpError(404, "This order doesn't exist.");
  if (order.pay === "COMPLETED") throw new HttpError(409, `Order #${order.token} is already paid.`);
  if (order.status === "CANCELLED") throw new HttpError(409, `Order #${order.token} was cancelled.`);
  if (!(await autoConfirmOn(order.shopId))) throw new HttpError(409, "This shop takes UPI straight to its own account. Pay with your UPI app.");
  const gateway = (await account(order.shopId))!;
  const id = newId("op");
  const expires = new Date(Date.now() + CHECKOUT_MINUTES * 60_000);
  await query("UPDATE vm.order_payment SET status = 'expired' WHERE order_id = $1 AND status = 'created'", [order.id]);
  await query("INSERT INTO vm.order_payment (id, shop_id, order_id, amount_paise, provider, expires_at) VALUES ($1, $2, $3, $4, $5, $6)", [id, order.shopId, order.id, order.total, providerName(), expires]);
  const shop = await row<{ name: string }>("shops", order.shopId);
  const { safeReturn } = await import("@/server/billing/service");
  const back = safeReturn(input.returnTo, order.publicToken ? `/track/${order.publicToken}` : "/");
  try {
    const result = await (await provider()).checkout({
      id,
      amountPaise: order.total,
      note: `${shop?.name ?? "Order"} #${order.token}`,
      payer: { id: order.customerId, name: order.customer || "Customer", phone: order.phone },
      returnUrl: `${appUrl()}/pay/${id}/done?to=${encodeURIComponent(back)}`,
      expiresAt: expires,
      merchant: gateway.merchant_ref
    });
    await query("UPDATE vm.order_payment SET provider_ref = $2 WHERE id = $1", [id, result.ref]);
    return { id, url: `${appUrl()}/pay/${id}`, launch: result.launch };
  } catch (error) {
    await query("UPDATE vm.order_payment SET status = 'failed' WHERE id = $1", [id]);
    console.error(`[payments] ${id}: ${(error as Error).message}`);
    throw new HttpError(502, "The payment page didn't open. Pay with your UPI app instead.");
  }
}

export async function orderPayment(id: string): Promise<OrderPayment | null> {
  const [found] = await query<OrderPayment>("SELECT * FROM vm.order_payment WHERE id = $1", [id]);
  return found ?? null;
}

/** Latest state; asks the gateway when no webhook has arrived yet. */
export async function checkOrderPayment(id: string) {
  const found = await orderPayment(id);
  if (!found) throw new HttpError(404, "This payment doesn't exist.");
  if (found.status === "created") {
    const gateway = await account(found.shop_id);
    const seen = await (await provider(found.provider as "sandbox" | "cashfree")).status(id, gateway?.merchant_ref).catch(() => null);
    if (seen && seen.status !== "pending") await onOrderPayment(id, seen.status, seen.paymentRef, seen.amountPaise);
  }
  return (await orderPayment(id))!;
}

/** The gateway says a customer's payment went through (or didn't). Safe to repeat. */
export async function onOrderPayment(id: string, status: string, paymentRef?: string, amountPaise?: number) {
  const done = await tx(async (db) => {
    const { rows } = await db.query<OrderPayment>("SELECT * FROM vm.order_payment WHERE id = $1 FOR UPDATE", [id]);
    const p = rows[0];
    if (!p || p.status !== "created") return null;
    if (status !== "paid") {
      await db.query("UPDATE vm.order_payment SET status = $2 WHERE id = $1", [id, status === "expired" ? "expired" : "failed"]);
      return null;
    }
    if (amountPaise !== undefined && amountPaise !== p.amount_paise) {
      console.error(`[payments] ${id} paid ${amountPaise} of ${p.amount_paise}; the shop will see it in Payments to check`);
    }
    await db.query("UPDATE vm.order_payment SET status = 'paid', paid_at = now(), payment_ref = $2 WHERE id = $1", [id, paymentRef ?? null]);
    return { ...p, payment_ref: paymentRef ?? null, paid: amountPaise ?? p.amount_paise };
  });
  if (!done) return;
  const order = await row<OrderRow>("orders", done.order_id);
  if (!order) return;
  const at = Date.now();
  if (order.pay !== "COMPLETED") {
    const paymentId = `p_${done.id.slice(3)}`;
    await commitSystem(
      done.shop_id,
      "payment.received",
      `Paid online for #${order.token}, verified by the gateway`,
      [
        { table: "payments", op: "put", id: paymentId, row: { id: paymentId, shopId: done.shop_id, orderId: order.id, token: order.token, amount: done.paid, method: "ONLINE", status: "COMPLETED", ref: done.payment_ref ?? done.id, payer: order.customer, at, via: "gateway" } },
        { table: "orders", op: "patch", id: order.id, patch: { pay: "COMPLETED", method: "ONLINE", paidVia: "gateway", updatedAt: at } }
      ],
      "gateway"
    );
  }
  // Paid after it was cancelled, or paid twice: send it back.
  if (order.status === "CANCELLED" || order.pay === "COMPLETED") await enqueue("payments.refund", { orderPaymentId: done.id, reason: order.status === "CANCELLED" ? "Order cancelled" : "Paid twice" });
}

/** When a paid order is cancelled: refund through the shop's gateway. */
export async function refundForOrder(orderId: string, reason: string) {
  const [paid] = await query<{ id: string }>("SELECT id FROM vm.order_payment WHERE order_id = $1 AND status = 'paid' ORDER BY paid_at DESC LIMIT 1", [orderId]);
  if (paid) await enqueue("payments.refund", { orderPaymentId: paid.id, reason }, { dedupe: `refund:${paid.id}` });
}

/** Job: asks the gateway for the refund. */
export async function refundJob(payload: { orderPaymentId: string; reason: string }) {
  const p = await orderPayment(payload.orderPaymentId);
  if (!p || p.status !== "paid") return;
  const gateway = await account(p.shop_id);
  const refundId = `rf_${randomBytes(8).toString("hex")}`;
  await (await provider(p.provider as "sandbox" | "cashfree")).refund({ paymentId: p.id, refundId, amountPaise: p.amount_paise, reason: payload.reason, merchant: gateway?.merchant_ref });
  await query("UPDATE vm.order_payment SET status = 'refunding', refund_ref = $2 WHERE id = $1", [p.id, refundId]);
}

/** The gateway finished a refund. */
export async function onRefund(refundId: string, status: string) {
  const [p] = await query<OrderPayment>("SELECT * FROM vm.order_payment WHERE refund_ref = $1", [refundId]);
  if (!p || p.status !== "refunding") return;
  if (status === "failed") {
    await query("UPDATE vm.order_payment SET status = 'paid', refund_ref = NULL WHERE id = $1", [p.id]);
    console.error(`[payments] refund ${refundId} for ${p.id} failed; the shop must refund by UPI`);
    return;
  }
  if (status !== "done") return;
  await query("UPDATE vm.order_payment SET status = 'refunded', refunded_at = now() WHERE id = $1", [p.id]);
  const order = await row<OrderRow>("orders", p.order_id);
  const paymentId = `p_${p.id.slice(3)}`;
  await commitSystem(
    p.shop_id,
    "payment.refunded",
    `Refund sent for #${order?.token ?? ""}`,
    [
      { table: "payments", op: "patch", id: paymentId, patch: { status: "REFUNDED" } },
      ...(order ? [{ table: "orders" as const, op: "patch" as const, id: order.id, patch: { pay: "REFUNDED", updatedAt: Date.now() } }] : [])
    ],
    "gateway"
  );
}

// ---------------------------------------------------------------- the shop's gateway account

export async function connect(grant: Grant, shopId: string, returnTo?: string) {
  if (!(grant.role === "admin" || (grant.role === "owner" && grant.shopId === shopId))) throw new HttpError(403, "Only the owner can connect a payment account.");
  assertPaymentsOpen();
  const [sub] = await query<{ plan: string }>("SELECT plan FROM vm.subscription WHERE shop_id = $1", [shopId]);
  if (sub?.plan !== "pro") throw new HttpError(409, "Automatic payment checks come with Pro. Choose Pro first.");
  const shop = await row<{ name: string; legalName?: string; phone: string }>("shops", shopId);
  if (!shop) throw new HttpError(404, "This business no longer exists.");
  const [owner] = await query<{ email: string | null; phone: string | null }>("SELECT email, phone FROM vm.account WHERE role = 'owner' AND shop_id = $1 LIMIT 1", [shopId]);
  const { safeReturn } = await import("@/server/billing/service");
  const back = safeReturn(returnTo, "/console/settings/bank");
  // A gateway wants a web address to come back to: the phone apps' own address goes through /pay/back.
  const returnUrl = back.startsWith("/") ? `${appUrl()}${back}` : `${appUrl()}/pay/back?to=${encodeURIComponent(back)}`;
  const result = await (await provider()).onboard({ shopId, name: shop.legalName || shop.name, phone: owner?.phone ?? shop.phone, email: owner?.email, returnUrl });
  await query(
    `INSERT INTO vm.gateway_account (shop_id, provider, merchant_ref, status) VALUES ($1, $2, $3, 'onboarding')
     ON CONFLICT (shop_id) DO UPDATE SET provider = EXCLUDED.provider, merchant_ref = EXCLUDED.merchant_ref, status = CASE WHEN vm.gateway_account.status = 'active' THEN 'active' ELSE 'onboarding' END, updated_at = now()`,
    [shopId, providerName(), result.ref]
  );
  return { url: result.url };
}

export async function gatewayAccount(grant: Grant, shopId: string) {
  if (!(grant.role === "admin" || ((grant.role === "owner" || grant.role === "staff") && grant.shopId === shopId))) throw new HttpError(403, "Not your business.");
  let found = await account(shopId);
  if (found?.status === "onboarding" && found.merchant_ref) {
    const status = await (await provider(found.provider as "sandbox" | "cashfree")).merchantStatus(found.merchant_ref).catch(() => null);
    if (status && status !== "onboarding") await onMerchant(shopId, status, found.merchant_ref);
    found = await account(shopId);
  }
  return { status: found?.status ?? "none", provider: found?.provider ?? null, autoConfirm: await autoConfirmOn(shopId) };
}

export async function disconnect(grant: Grant, shopId: string) {
  if (!(grant.role === "admin" || (grant.role === "owner" && grant.shopId === shopId))) throw new HttpError(403, "Only the owner can do this.");
  await query("UPDATE vm.gateway_account SET status = 'disconnected', updated_at = now() WHERE shop_id = $1", [shopId]);
  const { syncShop } = await import("@/server/billing/service");
  await syncShop(shopId);
  return gatewayAccount(grant, shopId);
}

export async function onMerchant(shopId: string, status: string, ref?: string) {
  const mapped = status === "active" ? "active" : status === "suspended" ? "suspended" : "onboarding";
  await query("UPDATE vm.gateway_account SET status = $2, merchant_ref = COALESCE($3, merchant_ref), updated_at = now() WHERE shop_id = $1 AND status <> 'disconnected'", [shopId, mapped, ref ?? null]);
  const { syncShop, notifyOwner } = await import("@/server/billing/service");
  await syncShop(shopId);
  if (mapped === "active") await notifyOwner(shopId, "Payments are checked automatically now", "Customers can pay by UPI, card or netbanking, and orders show Paid as soon as the money arrives.");
}
