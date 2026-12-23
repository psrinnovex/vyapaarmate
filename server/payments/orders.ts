import { randomBytes } from "node:crypto";
import { CHECKOUT_MINUTES } from "@/features/billing/plans";
import { query, tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { commitSystem } from "@/server/sync/service";
import { isSealed, seal, unseal } from "@/server/secrets";
import { teamCan } from "@/features/team";
import { accessIn, type Grant } from "@/server/sync/visibility";
import { appUrl, provider, shopProviderName, type Launch, type PaymentProvider, type ShopKeys } from "./provider";

/**
 * The auto-confirm lane (docs/strategy/money-flow.md), on every plan: a shop that pasted its own
 * Cashfree keys takes its customers' order payments in its own Cashfree account. The money settles to
 * the shop, never to us, and we hold no gateway account or key of ours for it. A paid order is marked
 * "Paid, verified" by the gateway; a cancelled one is refunded automatically through the same account.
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

interface Gateway {
  provider: "sandbox" | "cashfree";
  status: "onboarding" | "active" | "suspended" | "disconnected";
  app_id: string | null;
  secret_sealed: string | null;
  mode: "sandbox" | "production" | null;
  checked_at: Date | null;
}

async function account(shopId: string) {
  const [found] = await query<Gateway>("SELECT provider, status, app_id, secret_sealed, mode, checked_at FROM vm.gateway_account WHERE shop_id = $1", [shopId]);
  return found ?? null;
}

/** Both keys are stored sealed (server/secrets.ts), each bound to the shop; neither is ever sent back. */
const sealAppId = (shopId: string, appId: string) => seal(appId, `${shopId}:app`);
const openAppId = (shopId: string, stored: string) => (isSealed(stored) ? unseal(stored, `${shopId}:app`) : stored);

function keysOf(shopId: string, gateway: Gateway | null): ShopKeys | null {
  if (!gateway?.app_id || !gateway.secret_sealed || !gateway.mode) return null;
  return { appId: openAppId(shopId, gateway.app_id), secret: unseal(gateway.secret_sealed, shopId), mode: gateway.mode };
}

/** The shop's own keys, for its gateway's webhooks and calls. Null when it has none saved. */
export async function shopKeys(shopId: string) {
  return keysOf(shopId, await account(shopId));
}

/** Customers pay through the shop's gateway once the shop has saved working keys (any plan). */
export async function autoConfirmOn(shopId: string) {
  const gateway = await account(shopId);
  return gateway?.status === "active" && Boolean(gateway.app_id && gateway.secret_sealed);
}

/** Cashfree refused the shop's keys (changed or deleted in its dashboard): customers pay its UPI ID until the owner adds new ones. */
async function keysRefused(shopId: string, error: unknown) {
  if ((error as { status?: number }).status !== 401) return;
  const changed = await query("UPDATE vm.gateway_account SET status = 'suspended', updated_at = now() WHERE shop_id = $1 AND status = 'active' RETURNING shop_id", [shopId]);
  // Told once, when the keys stop working, not on every call that finds them refused.
  if (!changed.length) return;
  const { syncShop, notifyOwner } = await import("@/server/billing/service");
  await syncShop(shopId);
  await notifyOwner(shopId, "Cashfree refused your keys", "Customers pay your UPI ID until you add your current Cashfree keys in Settings, Getting paid.", "/console/settings/bank");
}

function canPay(grant: Grant, order: OrderRow, key?: string | null) {
  if (teamCan(accessIn(grant), "orders.see")) return true;
  if ((grant.role === "owner" || grant.role === "staff") && grant.shopId === order.shopId) return true;
  if (grant.phone && grant.phone === order.phone) return true;
  return Boolean(key && order.publicToken && key === order.publicToken);
}

export async function startOrderPayment(grant: Grant, input: { orderId: string; key?: string | null; returnTo?: string }): Promise<{ id: string; url: string; launch: Launch }> {
  const order = await row<OrderRow>("orders", input.orderId);
  if (!order || !canPay(grant, order, input.key)) throw new HttpError(404, "This order doesn't exist.");
  if (order.pay === "COMPLETED") throw new HttpError(409, `Order #${order.token} is already paid.`);
  if (order.status === "CANCELLED") throw new HttpError(409, `Order #${order.token} was cancelled.`);
  if (!(await autoConfirmOn(order.shopId))) throw new HttpError(409, "This shop takes UPI straight to its own account. Pay with your UPI app.");
  const gateway = (await account(order.shopId))!;
  const keys = keysOf(order.shopId, gateway);
  const id = newId("op");
  const expires = new Date(Date.now() + CHECKOUT_MINUTES * 60_000);
  await query("UPDATE vm.order_payment SET status = 'expired' WHERE order_id = $1 AND status = 'created'", [order.id]);
  await query("INSERT INTO vm.order_payment (id, shop_id, order_id, amount_paise, provider, expires_at) VALUES ($1, $2, $3, $4, $5, $6)", [id, order.shopId, order.id, order.total, gateway.provider, expires]);
  const shop = await row<{ name: string }>("shops", order.shopId);
  const { safeReturn } = await import("@/server/billing/service");
  const back = safeReturn(input.returnTo, order.publicToken ? `/track/${order.publicToken}` : "/");
  try {
    const result = await (await provider(gateway.provider)).checkout({
      id,
      amountPaise: order.total,
      note: `${shop?.name ?? "Order"} #${order.token}`,
      payer: { id: order.customerId, name: order.customer || "Customer", phone: order.phone },
      returnUrl: `${appUrl()}/pay/${id}/done?to=${encodeURIComponent(back)}`,
      expiresAt: expires,
      merchant: keys,
      shopId: order.shopId
    });
    await query("UPDATE vm.order_payment SET provider_ref = $2 WHERE id = $1", [id, result.ref]);
    // If no webhook arrives (closed browser, network), the payment is still asked about once it expires.
    await enqueue("payments.checkOrder", { orderPaymentId: id }, { delaySeconds: CHECKOUT_MINUTES * 60 + 60, dedupe: `check:${id}` });
    return { id, url: `${appUrl()}/pay/${id}`, launch: result.launch };
  } catch (error) {
    await query("UPDATE vm.order_payment SET status = 'failed' WHERE id = $1", [id]);
    console.error(`[payments] ${id}: ${(error as Error).message}`);
    await keysRefused(order.shopId, error);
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
    const keys = await shopKeys(found.shop_id).catch(() => null);
    // A shop's payment is only ever asked about with that shop's own keys.
    if (found.provider === "cashfree" && !keys) return found;
    const seen = await (await provider(found.provider as "sandbox" | "cashfree")).status(id, keys).catch(() => null);
    if (seen && seen.status !== "pending") await onOrderPayment(id, seen.status, seen.paymentRef, seen.amountPaise);
  }
  return (await orderPayment(id))!;
}

/**
 * The gateway says a customer's payment went through (or didn't). Safe to repeat. A success after
 * a failed try or after the link expired still counts: the customer can try again on the same
 * checkout, and money taken late is money taken (if the order is gone by then, it goes back).
 */
export async function onOrderPayment(id: string, status: string, paymentRef?: string, amountPaise?: number) {
  const done = await tx(async (db) => {
    const { rows } = await db.query<OrderPayment>("SELECT * FROM vm.order_payment WHERE id = $1 FOR UPDATE", [id]);
    const p = rows[0];
    if (!p) return null;
    if (status !== "paid") {
      if (p.status === "created") await db.query("UPDATE vm.order_payment SET status = $2 WHERE id = $1", [id, status === "expired" ? "expired" : "failed"]);
      return null;
    }
    if (p.status !== "created" && p.status !== "failed" && p.status !== "expired") return null;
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

/**
 * Job: once a payment's link has expired, asks the gateway what happened (in case no webhook came).
 * If the gateway can't be asked, the job fails and is retried; a payment is only marked expired
 * after the gateway itself still shows it unpaid 30 minutes past its expiry.
 */
export async function checkOrderJob(payload: { orderPaymentId: string; tries?: number }) {
  const p = await orderPayment(payload.orderPaymentId);
  if (!p || p.status !== "created") return;
  const keys = await shopKeys(p.shop_id);
  // Keys removed: only the shop's own keys may ask; a late webhook can still settle it.
  if (p.provider === "cashfree" && !keys) return;
  let seen: Awaited<ReturnType<PaymentProvider["status"]>>;
  try {
    seen = await (await provider(p.provider as "sandbox" | "cashfree")).status(p.id, keys);
  } catch (error) {
    // Refused keys won't work on a retry; anything else (network, Cashfree down) is retried.
    if ((error as { status?: number }).status === 401) return keysRefused(p.shop_id, error);
    throw error;
  }
  if (seen.status !== "pending") return onOrderPayment(p.id, seen.status, seen.paymentRef, seen.amountPaise);
  const [late] = await query<{ late: boolean }>("SELECT expires_at < now() - interval '30 minutes' AS late FROM vm.order_payment WHERE id = $1", [p.id]);
  if (late?.late) await query("UPDATE vm.order_payment SET status = 'expired' WHERE id = $1 AND status = 'created'", [p.id]);
  else if ((payload.tries ?? 1) < 3) await enqueue("payments.checkOrder", { orderPaymentId: p.id, tries: (payload.tries ?? 1) + 1 }, { delaySeconds: 30 * 60 });
}

/** Job: asks the shop's gateway for the refund, then follows it until it is done. */
export async function refundJob(payload: { orderPaymentId: string; reason: string }) {
  const p = await orderPayment(payload.orderPaymentId);
  if (!p || p.status !== "paid") return;
  const keys = await shopKeys(p.shop_id);
  if (p.provider === "cashfree" && !keys) return refundStuck(p, "Your Cashfree keys were removed");
  const refundId = `rf_${randomBytes(8).toString("hex")}`;
  try {
    await (await provider(p.provider as "sandbox" | "cashfree")).refund({ paymentId: p.id, refundId, amountPaise: p.amount_paise, reason: payload.reason, merchant: keys });
  } catch (error) {
    await keysRefused(p.shop_id, error);
    throw error;
  }
  await query("UPDATE vm.order_payment SET status = 'refunding', refund_ref = $2 WHERE id = $1", [p.id, refundId]);
  // Shops do not set up refund webhooks in their own dashboards: the refund is followed by asking.
  await enqueue("payments.refundCheck", { orderPaymentId: p.id, tries: 1 }, { delaySeconds: 15 * 60 });
}

/** Job: asks the shop's gateway how a refund is going, at longer gaps, for about five days. */
export async function refundCheckJob(payload: { orderPaymentId: string; tries: number }) {
  const p = await orderPayment(payload.orderPaymentId);
  if (!p || p.status !== "refunding" || !p.refund_ref) return;
  const keys = await shopKeys(p.shop_id).catch(() => null);
  if (p.provider === "cashfree" && !keys) return refundStuck(p, "Your Cashfree keys were removed");
  const status = await (await provider(p.provider as "sandbox" | "cashfree")).refundStatus({ paymentId: p.id, refundId: p.refund_ref, merchant: keys }).catch(() => "pending" as const);
  if (status !== "pending") return onRefund(p.refund_ref, status);
  const gaps = [15 * 60, 60 * 60, 6 * 3600, 12 * 3600, 24 * 3600];
  if (payload.tries <= 10) return enqueue("payments.refundCheck", { orderPaymentId: p.id, tries: payload.tries + 1 }, { delaySeconds: gaps[Math.min(payload.tries, gaps.length - 1)] });
  // Still in progress after about five days: the owner follows it up with Cashfree (no second refund by UPI, it may still arrive).
  const order = await row<OrderRow>("orders", p.order_id);
  const { notifyOwner } = await import("@/server/billing/service");
  await notifyOwner(p.shop_id, `Refund #${order?.token ?? ""} still in progress`, `Cashfree still shows the refund of ₹${(p.amount_paise / 100).toFixed(2)} as in progress after 5 days. Check it under Refunds in your Cashfree dashboard, or ask Cashfree support.`, "/console/orders");
}

async function refundStuck(p: OrderPayment, why: string) {
  const order = await row<OrderRow>("orders", p.order_id);
  const { notifyOwner } = await import("@/server/billing/service");
  await notifyOwner(p.shop_id, `Refund #${order?.token ?? ""} by UPI`, `${why}, so the refund of ₹${(p.amount_paise / 100).toFixed(2)} couldn't go back automatically. Send it to the customer by UPI.`, "/console/orders");
}

/** The gateway finished a refund. */
export async function onRefund(refundId: string, status: string) {
  const [p] = await query<OrderPayment>("SELECT * FROM vm.order_payment WHERE refund_ref = $1", [refundId]);
  if (!p || p.status !== "refunding") return;
  if (status === "failed") {
    await query("UPDATE vm.order_payment SET status = 'paid', refund_ref = NULL WHERE id = $1", [p.id]);
    console.error(`[payments] refund ${refundId} for ${p.id} failed; the shop must refund by UPI`);
    await refundStuck(p, "Cashfree couldn't send the refund");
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

const APP_ID = /^[A-Za-z0-9_-]{6,80}$/;
const SECRET = /^[A-Za-z0-9_\-.]{8,200}$/;

/**
 * The owner pastes their own Cashfree App ID and secret key (Cashfree dashboard, Developers, API
 * keys). We ask Cashfree whether it accepts them before saving; the secret is sealed and never shown
 * again. Works on every plan.
 */
export async function connectKeys(grant: Grant, shopId: string, input: { appId: string; secret: string }) {
  if (!(accessIn(grant) === "all" || (grant.role === "owner" && grant.shopId === shopId))) throw new HttpError(403, "Only the owner can add payment keys.");
  const shop = await row<{ name: string }>("shops", shopId);
  if (!shop) throw new HttpError(404, "This business no longer exists.");
  const appId = input.appId.trim();
  const secret = input.secret.trim();
  if (!APP_ID.test(appId)) throw new HttpError(400, "That doesn't look like a Cashfree App ID. Copy it from Developers, API keys");
  if (!SECRET.test(secret)) throw new HttpError(400, "That doesn't look like a Cashfree secret key. Copy it from Developers, API keys");
  const name = shopProviderName();
  let mode: "sandbox" | "production" | null;
  try {
    mode = await (await provider(name)).checkKeys({ appId, secret });
  } catch (error) {
    console.error(`[payments] key check for ${shopId}: ${(error as Error).message}`);
    throw new HttpError(502, "Cashfree didn't answer. Try again in a minute");
  }
  if (!mode) throw new HttpError(400, "Cashfree didn't accept these keys. Check the App ID and secret key and try again");
  if (mode === "sandbox" && process.env.NODE_ENV === "production" && process.env.VM_ALLOW_TEST_PAYMENTS !== "true") {
    throw new HttpError(400, "These are Cashfree test keys. Switch your Cashfree dashboard to Production and make production keys");
  }
  await query(
    `INSERT INTO vm.gateway_account (shop_id, provider, status, app_id, secret_sealed, mode, checked_at) VALUES ($1, $2, 'active', $3, $4, $5, now())
     ON CONFLICT (shop_id) DO UPDATE SET provider = EXCLUDED.provider, status = 'active', app_id = EXCLUDED.app_id, secret_sealed = EXCLUDED.secret_sealed,
       mode = EXCLUDED.mode, checked_at = now(), merchant_ref = NULL, updated_at = now()`,
    [shopId, name, sealAppId(shopId, appId), seal(secret, shopId), mode]
  );
  const { syncShop } = await import("@/server/billing/service");
  await syncShop(shopId);
  return gatewayAccount(grant, shopId);
}

const mask = (appId: string | null) => (appId ? `${appId.slice(0, 4)}••••${appId.slice(-4)}` : null);

export async function gatewayAccount(grant: Grant, shopId: string) {
  if (!(teamCan(accessIn(grant), "shops.see") || ((grant.role === "owner" || grant.role === "staff") && grant.shopId === shopId))) throw new HttpError(403, "Not your business.");
  const found = await account(shopId);
  const saved = Boolean(found?.app_id && found.secret_sealed);
  return {
    status: saved ? found!.status : "none",
    provider: found?.provider ?? null,
    mode: saved ? found!.mode : null,
    appId: saved ? mask(openAppId(shopId, found!.app_id!)) : null,
    checkedAt: saved && found!.checked_at ? new Date(found!.checked_at).getTime() : null,
    // The address to add in Cashfree's Whitelisting: the payment page opens there, on the website and in the apps.
    site: appUrl(),
    autoConfirm: await autoConfirmOn(shopId)
  };
}

/** Removes the shop's keys; customers pay its UPI ID again. */
export async function disconnect(grant: Grant, shopId: string) {
  if (!(accessIn(grant) === "all" || (grant.role === "owner" && grant.shopId === shopId))) throw new HttpError(403, "Only the owner can do this.");
  await query("UPDATE vm.gateway_account SET status = 'disconnected', app_id = NULL, secret_sealed = NULL, updated_at = now() WHERE shop_id = $1", [shopId]);
  const { syncShop } = await import("@/server/billing/service");
  await syncShop(shopId);
  return gatewayAccount(grant, shopId);
}
