import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { HttpError } from "@/server/http";
import { appUrl, type MandateStatus, type PaymentProvider, type PayStatus, type ProviderEvent, type ShopKeys } from "./provider";

/**
 * Cashfree: Payment Gateway orders and refunds, and Subscriptions (UPI AutoPay) for our plans.
 * - Our plan payments use our own account: VM_PAYMENT_PROVIDER=cashfree, CASHFREE_ENV=sandbox|production,
 *   CASHFREE_APP_ID, CASHFREE_SECRET_KEY.
 * - A shop's customers pay the shop's own account, with the App ID and secret key its owner pasted in
 *   Getting paid. We hold no account or key of ours for that money, and refunds go back the same way.
 * Before the first live payment, check each call below against Cashfree's current API reference
 * (versions change); the sandbox test in docs/billing.md walks every path.
 */

const API_VERSION = process.env.CASHFREE_API_VERSION ?? "2025-01-01";
const mode = (): "sandbox" | "production" => (process.env.CASHFREE_ENV === "production" ? "production" : "sandbox");
const base = (m: "sandbox" | "production") => (m === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg");
const pgBase = (merchant?: ShopKeys | null) => base(merchant ? merchant.mode : mode());

function need(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Cashfree is not set up: add ${name}.`);
  return value;
}

/** The shop's own keys, or (for our plan payments) ours. */
function headers(merchant?: ShopKeys | null): Record<string, string> {
  const id = merchant ? merchant.appId : need("CASHFREE_APP_ID");
  const secret = merchant ? merchant.secret : need("CASHFREE_SECRET_KEY");
  return { "content-type": "application/json", "x-api-version": API_VERSION, "x-request-id": randomUUID(), "x-client-id": id, "x-client-secret": secret };
}

/** A gateway answer that is not a success. `status` lets callers tell refused keys (401) apart. */
export class CashfreeError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function call<T>(url: string, init: { method?: string; body?: unknown; merchant?: ShopKeys | null; idempotency?: string } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { ...headers(init.merchant), ...(init.idempotency ? { "x-idempotency-key": init.idempotency } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string; code?: string };
  if (!res.ok) throw new CashfreeError(res.status, `Cashfree ${res.status}: ${data.message ?? data.code ?? "request failed"}`);
  return data;
}

const rupees = (paise: number) => Number((paise / 100).toFixed(2));
const toPaise = (amount: unknown) => Math.round(Number(amount ?? 0) * 100);
const phone10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

export const cashfree: PaymentProvider = {
  name: "cashfree",

  async checkout(input) {
    const data = await call<{ payment_session_id?: string; cf_order_id?: string | number }>(`${pgBase(input.merchant)}/orders`, {
      merchant: input.merchant,
      idempotency: input.id,
      body: {
        order_id: input.id,
        order_amount: rupees(input.amountPaise),
        order_currency: "INR",
        order_note: input.note.slice(0, 200),
        order_expiry_time: input.expiresAt.toISOString(),
        customer_details: { customer_id: input.payer.id.replace(/[^\w-]/g, "_").slice(0, 50), customer_name: input.payer.name.slice(0, 99), customer_phone: phone10(input.payer.phone), ...(input.payer.email ? { customer_email: input.payer.email } : {}) },
        // A shop's payments come back to that shop's own address, checked with its own secret key.
        order_meta: { return_url: input.returnUrl, notify_url: `${appUrl()}/api/v2/webhooks/cashfree${input.merchant && input.shopId ? `/${encodeURIComponent(input.shopId)}` : ""}` },
        order_tags: { vm: input.id.startsWith("op_") ? "order" : "plan" }
      }
    });
    if (!data.payment_session_id) throw new Error("Cashfree did not return a payment session.");
    return { ref: data.payment_session_id, launch: { kind: "cashfree", sessionId: data.payment_session_id, mode: input.merchant?.mode ?? mode(), flow: "payment" } };
  },

  async status(id, merchant) {
    const order = await call<{ order_status?: string; order_amount?: number }>(`${pgBase(merchant)}/orders/${encodeURIComponent(id)}`, { merchant });
    if (order.order_status === "PAID") {
      const payments = await call<{ cf_payment_id?: string | number; payment_status?: string; payment_amount?: number }[]>(`${pgBase(merchant)}/orders/${encodeURIComponent(id)}/payments`, { merchant });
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
    await call(`${pgBase(input.merchant)}/orders/${encodeURIComponent(input.paymentId)}/refunds`, {
      merchant: input.merchant,
      idempotency: input.refundId,
      body: { refund_amount: rupees(input.amountPaise), refund_id: input.refundId, refund_note: input.reason.slice(0, 100) }
    });
    return { ref: input.refundId };
  },

  async refundStatus(input) {
    const data = await call<{ refund_status?: string }>(`${pgBase(input.merchant)}/orders/${encodeURIComponent(input.paymentId)}/refunds/${encodeURIComponent(input.refundId)}`, { merchant: input.merchant });
    return data.refund_status === "SUCCESS" ? "done" : data.refund_status === "CANCELLED" ? "failed" : "pending";
  },

  async checkKeys(keys) {
    // Looking up an order that cannot exist: Cashfree answers 404 to good keys and 401 to wrong ones.
    // Test keys usually carry "test" in the secret, so that environment is asked first.
    const order = /test/i.test(keys.secret) ? (["sandbox", "production"] as const) : (["production", "sandbox"] as const);
    for (const m of order) {
      try {
        await call(`${base(m)}/orders/vm_keycheck_${randomBytes(6).toString("hex")}`, { merchant: { ...keys, mode: m } });
        return m;
      } catch (error) {
        if (!(error instanceof CashfreeError)) throw error;
        if (error.status === 404) return m;
        if (error.status !== 401 && error.status !== 403) throw error;
      }
    }
    return null;
  },

  verify(raw, h, shopSecret) {
    const timestamp = h.get("x-webhook-timestamp") ?? "";
    const signature = h.get("x-webhook-signature") ?? "";
    const secret = shopSecret ?? process.env.CASHFREE_SECRET_KEY?.trim();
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
    }
    return out.filter((e) => e.id);
  }
};
