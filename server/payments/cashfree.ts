import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { HttpError } from "@/server/http";
import { appUrl, type MandateStatus, type MerchantStatus, type PaymentProvider, type PayStatus, type ProviderEvent } from "./provider";

/**
 * Cashfree: Payment Gateway orders and refunds, Subscriptions (UPI AutoPay) for our plans, and the
 * Partner API for each Pro shop's own account. Switch it on with VM_PAYMENT_PROVIDER=cashfree and:
 *   CASHFREE_ENV=sandbox|production, CASHFREE_APP_ID, CASHFREE_SECRET_KEY (our account, plan payments)
 *   CASHFREE_PARTNER_API_KEY (Partner programme: onboarding shops and acting for their accounts)
 * Before the first live payment, check each call below against Cashfree's current API reference
 * (versions change); the sandbox test in docs/billing.md walks every path.
 */

const API_VERSION = process.env.CASHFREE_API_VERSION ?? "2025-01-01";
const mode = (): "sandbox" | "production" => (process.env.CASHFREE_ENV === "production" ? "production" : "sandbox");
const pgBase = () => (mode() === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg");
const partnerBase = () => (mode() === "production" ? "https://api.cashfree.com/partners" : "https://api-sandbox.cashfree.com/partners");

function need(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Cashfree is not set up: add ${name}.`);
  return value;
}

/** Our own account, or (with a merchant id) a shop's account through the Partner API. */
function headers(merchant?: string | null): Record<string, string> {
  const base = { "content-type": "application/json", "x-api-version": API_VERSION, "x-request-id": randomUUID() };
  if (merchant) return { ...base, "x-partner-apikey": need("CASHFREE_PARTNER_API_KEY"), "x-partner-merchantid": merchant };
  return { ...base, "x-client-id": need("CASHFREE_APP_ID"), "x-client-secret": need("CASHFREE_SECRET_KEY") };
}

async function call<T>(url: string, init: { method?: string; body?: unknown; merchant?: string | null; idempotency?: string; partner?: boolean } = {}): Promise<T> {
  const h = init.partner ? { "content-type": "application/json", "x-api-version": API_VERSION, "x-partner-apikey": need("CASHFREE_PARTNER_API_KEY") } : headers(init.merchant);
  const res = await fetch(url, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { ...h, ...(init.idempotency ? { "x-idempotency-key": init.idempotency } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; code?: string };
  if (!res.ok) throw new Error(`Cashfree ${res.status}: ${data.message ?? data.code ?? "request failed"}`);
  return data;
}

const rupees = (paise: number) => Number((paise / 100).toFixed(2));
const toPaise = (amount: unknown) => Math.round(Number(amount ?? 0) * 100);
const phone10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

export const cashfree: PaymentProvider = {
  name: "cashfree",

  async checkout(input) {
    const data = await call<{ payment_session_id?: string; cf_order_id?: string | number }>(`${pgBase()}/orders`, {
      merchant: input.merchant,
      idempotency: input.id,
      body: {
        order_id: input.id,
        order_amount: rupees(input.amountPaise),
        order_currency: "INR",
        order_note: input.note.slice(0, 200),
        order_expiry_time: input.expiresAt.toISOString(),
        customer_details: { customer_id: input.payer.id.replace(/[^\w-]/g, "_").slice(0, 50), customer_name: input.payer.name.slice(0, 99), customer_phone: phone10(input.payer.phone), ...(input.payer.email ? { customer_email: input.payer.email } : {}) },
        order_meta: { return_url: input.returnUrl, notify_url: `${appUrl()}/api/v2/webhooks/cashfree` },
        order_tags: { vm: input.id.startsWith("op_") ? "order" : "plan" }
      }
    });
    if (!data.payment_session_id) throw new Error("Cashfree did not return a payment session.");
    return { ref: data.payment_session_id, launch: { kind: "cashfree", sessionId: data.payment_session_id, mode: mode(), flow: "payment" } };
  },

  async status(id, merchant) {
    const order = await call<{ order_status?: string; order_amount?: number }>(`${pgBase()}/orders/${encodeURIComponent(id)}`, { merchant });
    if (order.order_status === "PAID") {
      const payments = await call<{ cf_payment_id?: string | number; payment_status?: string; payment_amount?: number }[]>(`${pgBase()}/orders/${encodeURIComponent(id)}/payments`, { merchant });
      const ok = payments.find((p) => p.payment_status === "SUCCESS");
      return { status: "paid", paymentRef: ok ? String(ok.cf_payment_id) : undefined, amountPaise: toPaise(ok?.payment_amount ?? order.order_amount) };
    }
    const status: PayStatus = order.order_status === "EXPIRED" || order.order_status === "TERMINATED" ? "expired" : "pending";
    return { status };
  },

  async mandate(input) {
    const data = await call<{ subscription_session_id?: string; cf_subscription_id?: string }>(`${pgBase()}/subscriptions`, {
      idempotency: input.id,
      body: {
        subscription_id: input.id,
        customer_details: { customer_name: input.payer.name.slice(0, 99), customer_phone: phone10(input.payer.phone), customer_email: input.payer.email ?? `${phone10(input.payer.phone)}@customers.vyapaarmate.com` },
        plan_details: {
          plan_name: input.note.slice(0, 40),
          plan_type: "PERIODIC",
          plan_currency: "INR",
          plan_amount: rupees(input.recurringPaise),
          plan_max_amount: rupees(input.maxPaise),
          plan_intervals: 1,
          plan_interval_type: input.cycle === "year" ? "YEAR" : "MONTH"
        },
        authorization_details: { authorization_amount: rupees(input.firstPaise), authorization_amount_refund: false, payment_methods: ["upi", "enach"] },
        subscription_meta: { return_url: input.returnUrl, notification_channel: ["SMS", "EMAIL"] },
        subscription_expiry_time: new Date(Date.now() + 10 * 365 * 86_400_000).toISOString()
      }
    });
    if (!data.subscription_session_id) throw new Error("Cashfree did not return a subscription session.");
    return { ref: input.id, launch: { kind: "cashfree", sessionId: data.subscription_session_id, mode: mode(), flow: "mandate" } };
  },

  async mandateStatus(ref) {
    const data = await call<{ subscription_status?: string }>(`${pgBase()}/subscriptions/${encodeURIComponent(ref)}`);
    const map: Record<string, MandateStatus> = { ACTIVE: "active", ON_HOLD: "paused", PAUSED: "paused", CANCELLED: "cancelled", CUSTOMER_CANCELLED: "cancelled", EXPIRED: "cancelled", COMPLETED: "cancelled", LINK_EXPIRED: "failed", CUSTOMER_PAUSED: "paused" };
    return map[data.subscription_status ?? ""] ?? "pending";
  },

  async charge(input) {
    await call(`${pgBase()}/subscriptions/pay`, {
      idempotency: input.id,
      body: { subscription_id: input.mandateRef, payment_id: input.id, payment_amount: rupees(input.amountPaise), payment_type: "CHARGE", payment_remarks: input.note.slice(0, 50) }
    });
    return { ref: input.id };
  },

  async chargeStatus(id, mandateRef) {
    const data = await call<{ payment_status?: string }>(`${pgBase()}/subscriptions/${encodeURIComponent(mandateRef)}/payments/${encodeURIComponent(id)}`);
    return data.payment_status === "SUCCESS" ? "paid" : data.payment_status === "FAILED" || data.payment_status === "CANCELLED" ? "failed" : "pending";
  },

  async cancelMandate(ref) {
    await call(`${pgBase()}/subscriptions/${encodeURIComponent(ref)}/manage`, { body: { subscription_id: ref, action: "CANCEL" } });
  },

  async refund(input) {
    await call(`${pgBase()}/orders/${encodeURIComponent(input.paymentId)}/refunds`, {
      merchant: input.merchant,
      idempotency: input.refundId,
      body: { refund_amount: rupees(input.amountPaise), refund_id: input.refundId, refund_note: input.reason.slice(0, 100) }
    });
    return { ref: input.refundId };
  },

  async refundStatus(input) {
    const data = await call<{ refund_status?: string }>(`${pgBase()}/orders/${encodeURIComponent(input.paymentId)}/refunds/${encodeURIComponent(input.refundId)}`, { merchant: input.merchant });
    return data.refund_status === "SUCCESS" ? "done" : data.refund_status === "CANCELLED" ? "failed" : "pending";
  },

  async onboard(input) {
    const merchantId = `vm_${input.shopId}`.slice(0, 40);
    await call(`${partnerBase()}/merchants`, {
      partner: true,
      idempotency: merchantId,
      body: { merchant_id: merchantId, merchant_name: input.name.slice(0, 100), merchant_email: input.email ?? `${phone10(input.phone)}@shops.vyapaarmate.com`, poc_phone: phone10(input.phone), merchant_site_url: appUrl() }
    }).catch((error: Error) => {
      // Asking twice for the same shop is fine.
      if (!/409|already/i.test(error.message)) throw error;
    });
    const link = await call<{ onboarding_link?: string }>(`${partnerBase()}/merchants/${merchantId}/onboarding_link`, {
      partner: true,
      body: { type: "account_onboarding", return_url: input.returnUrl }
    });
    if (!link.onboarding_link) throw new Error("Cashfree did not return an onboarding link.");
    return { ref: merchantId, url: link.onboarding_link };
  },

  async merchantStatus(ref) {
    const data = await call<{ onboarding_status?: string }>(`${partnerBase()}/merchants/${encodeURIComponent(ref)}`, { partner: true });
    const s = (data.onboarding_status ?? "").toUpperCase();
    return (s === "ACTIVE" ? "active" : s === "SUSPENDED" || s === "REJECTED" ? "suspended" : "onboarding") as MerchantStatus;
  },

  verify(raw, h) {
    const timestamp = h.get("x-webhook-timestamp") ?? "";
    const signature = h.get("x-webhook-signature") ?? "";
    const secret = process.env.CASHFREE_SECRET_KEY?.trim();
    if (!secret || !timestamp || !signature) throw new HttpError(401, "Invalid signature.");
    const expected = Buffer.from(createHmac("sha256", secret).update(timestamp + raw).digest("base64"));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new HttpError(401, "Invalid signature.");
  },

  events(payload) {
    const type = String(payload.type ?? "");
    const data = (payload.data ?? {}) as Record<string, Record<string, unknown> | undefined>;
    const out: ProviderEvent[] = [];
    const id = (v: unknown) => String(v ?? "");
    if (type.startsWith("PAYMENT_")) {
      const order = data.order ?? {};
      const payment = data.payment ?? {};
      const s = String(payment.payment_status ?? "");
      out.push({
        kind: "payment",
        id: id(order.order_id),
        status: s === "SUCCESS" ? "paid" : s === "FAILED" ? "failed" : s === "USER_DROPPED" ? "dropped" : "pending",
        ref: id(payment.cf_payment_id),
        amountPaise: toPaise(payment.payment_amount),
        eventId: `${type}:${id(payment.cf_payment_id)}`
      });
    } else if (type.startsWith("REFUND")) {
      const refund = data.refund ?? {};
      const s = String(refund.refund_status ?? "");
      out.push({ kind: "refund", id: id(refund.refund_id), status: s === "SUCCESS" ? "done" : s === "CANCELLED" ? "failed" : "pending", ref: id(refund.cf_refund_id), eventId: `${type}:${id(refund.cf_refund_id ?? refund.refund_id)}:${s}` });
    } else if (type === "SUBSCRIPTION_STATUS_CHANGED") {
      const sub = (data.subscription_details ?? {}) as Record<string, unknown>;
      const s = String(sub.subscription_status ?? "");
      const status = s === "ACTIVE" ? "active" : s.includes("CANCEL") || s === "EXPIRED" ? "cancelled" : s.includes("PAUSE") || s === "ON_HOLD" ? "paused" : s === "LINK_EXPIRED" ? "failed" : "pending";
      out.push({ kind: "mandate", id: id(sub.subscription_id), status, ref: id(sub.subscription_id), eventId: `${type}:${id(sub.subscription_id)}:${s}:${id(payload.event_time)}` });
    } else if (type.startsWith("SUBSCRIPTION_PAYMENT")) {
      const p = (data.payment_details ?? data) as Record<string, unknown>;
      const s = String(p.payment_status ?? "");
      out.push({ kind: "charge", id: id(p.payment_id), status: s === "SUCCESS" ? "paid" : s === "FAILED" ? "failed" : "pending", ref: id(p.cf_payment_id ?? p.payment_id), amountPaise: toPaise(p.payment_amount), eventId: `${type}:${id(p.cf_payment_id ?? p.payment_id)}:${s}` });
    } else if (type.includes("MERCHANT")) {
      const m = (data.merchant ?? data) as Record<string, unknown>;
      const s = String(m.onboarding_status ?? m.status ?? "").toUpperCase();
      const merchantId = id(m.merchant_id);
      out.push({ kind: "merchant", id: merchantId.replace(/^vm_/, ""), status: s === "ACTIVE" ? "active" : s === "SUSPENDED" || s === "REJECTED" ? "suspended" : "onboarding", ref: merchantId, eventId: `${type}:${merchantId}:${s}` });
    }
    return out.filter((e) => e.id);
  }
};
