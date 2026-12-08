import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { query } from "@/server/db";
import { HttpError } from "@/server/http";
import { enqueue } from "@/server/jobs/queue";
import { appUrl, type MandateStatus, type MerchantStatus, type PaymentProvider, type PayStatus, type ProviderEvent } from "./provider";

/**
 * The built-in test gateway. It behaves like a real one: a hosted page (/pay/<id>) where the payer
 * approves or declines, signed webhooks to /api/v2/webhooks/sandbox, mandates that are charged
 * each period, refunds and merchant onboarding that settle a few seconds later. No money moves.
 * Switch to Cashfree with VM_PAYMENT_PROVIDER=cashfree once its keys are in place.
 */

interface Session {
  id: string;
  kind: "payment" | "mandate" | "charge" | "refund" | "merchant";
  ref: string;
  amount: number | null;
  status: string;
  detail: Record<string, unknown>;
}

const settleSeconds = () => Number(process.env.VM_SANDBOX_SETTLE_SECONDS ?? 5);

function secret() {
  const value = process.env.VM_SANDBOX_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production" && process.env.VM_ALLOW_TEST_PAYMENTS === "true") throw new Error("Set VM_SANDBOX_SECRET to use test payments on a live site.");
  return "vm-sandbox-dev-secret";
}

export const signSandbox = (timestamp: string, raw: string) => createHmac("sha256", secret()).update(`${timestamp}.${raw}`).digest("hex");

async function session(kind: Session["kind"], id: string): Promise<Session | null> {
  const [row] = await query<Session>("SELECT id, kind, ref, amount, status, detail FROM vm.sandbox_session WHERE kind = $1 AND id = $2", [kind, `${kind}:${id}`]);
  return row ?? null;
}

async function save(kind: Session["kind"], id: string, ref: string, amount: number | null, status: string, detail: Record<string, unknown>) {
  await query(
    `INSERT INTO vm.sandbox_session (kind, id, ref, amount, status, detail) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET ref = EXCLUDED.ref, amount = EXCLUDED.amount, status = EXCLUDED.status, detail = EXCLUDED.detail, updated_at = now()`,
    [kind, `${kind}:${id}`, ref, amount, status, JSON.stringify(detail)]
  );
}

/** Sends events the way a gateway does: a signed POST to our webhook (or straight in, for tests). */
export async function deliver(events: Omit<ProviderEvent, "eventId">[]) {
  const withIds = events.map((event) => ({ ...event, eventId: `sbx_${randomUUID()}` }));
  await enqueue("sandbox.deliver", { events: withIds });
}

/** Job: POST the events to /api/v2/webhooks/sandbox, signed. Retried by the queue on failure. */
export async function deliverJob(payload: { events: ProviderEvent[] }) {
  if (process.env.VM_SANDBOX_DELIVERY === "inline") {
    const { recordWebhook } = await import("./events");
    await recordWebhook("sandbox", JSON.stringify({ events: payload.events }), payload.events);
    return;
  }
  const raw = JSON.stringify({ events: payload.events });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const res = await fetch(`${appUrl()}/api/v2/webhooks/sandbox`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-vm-timestamp": timestamp, "x-vm-signature": signSandbox(timestamp, raw) },
    body: raw,
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) throw new Error(`Test webhook answered ${res.status}`);
}

/** What the test checkout page shows for one of our ids. */
export async function sandboxView(id: string) {
  const found = (await session("payment", id)) ?? (await session("mandate", id));
  if (!found) return null;
  return { kind: found.kind as "payment" | "mandate", status: found.status, amount: found.amount ?? 0, detail: found.detail };
}

/** The tester's choice on the checkout page: pay, decline or close it. */
export async function sandboxAct(id: string, outcome: "paid" | "failed" | "dropped", options: { failRenewals?: boolean } = {}) {
  const found = (await session("payment", id)) ?? (await session("mandate", id));
  if (!found) throw new HttpError(404, "This test payment has expired. Start again.");
  if (found.status !== "pending") return { returnUrl: String(found.detail.returnUrl ?? appUrl()), status: found.status };
  const expires = Number(found.detail.expiresAt ?? 0);
  if (expires && Date.now() > expires) {
    await save(found.kind, id, found.ref, found.amount, "expired", found.detail);
    throw new HttpError(410, "This payment link has expired. Start again from your plan.");
  }
  const status = outcome === "paid" ? (found.kind === "mandate" ? "active" : "paid") : outcome === "failed" ? "failed" : "dropped";
  await save(found.kind, id, found.ref, found.amount, status, { ...found.detail, failRenewals: Boolean(options.failRenewals) });
  const paymentRef = `SBX${Date.now().toString().slice(-10)}`;
  if (found.kind === "payment") {
    await deliver([{ kind: "payment", id, status: outcome === "paid" ? "paid" : "failed", ref: paymentRef, amountPaise: found.amount ?? undefined }]);
  } else {
    await deliver([
      { kind: "mandate", id, status: outcome === "paid" ? "active" : "failed", ref: found.ref },
      { kind: "payment", id, status: outcome === "paid" ? "paid" : "failed", ref: paymentRef, amountPaise: found.amount ?? undefined }
    ]);
  }
  return { returnUrl: String(found.detail.returnUrl ?? appUrl()), status };
}

/** Test onboarding page: approve or reject the shop's account. */
export async function sandboxMerchantAct(shopId: string, outcome: "active" | "rejected") {
  const found = await session("merchant", shopId);
  if (!found) throw new HttpError(404, "Start connecting again from Bank and payments.");
  await save("merchant", shopId, found.ref, null, outcome === "active" ? "active" : "suspended", found.detail);
  await deliver([{ kind: "merchant", id: shopId, status: outcome === "active" ? "active" : "suspended", ref: found.ref }]);
  return { returnUrl: String(found.detail.returnUrl ?? appUrl()) };
}

/** Job: a charge or refund settles a few seconds after it was asked for. */
export async function settleJob(payload: { kind: "charge" | "refund"; id: string }) {
  const found = await session(payload.kind, payload.id);
  if (!found || found.status !== "pending") return;
  let ok = true;
  if (payload.kind === "charge") {
    const mandate = await query<{ detail: Record<string, unknown>; status: string }>("SELECT detail, status FROM vm.sandbox_session WHERE kind = 'mandate' AND ref = $1", [found.detail.mandateRef]);
    ok = mandate[0]?.status === "active" && !mandate[0]?.detail.failRenewals && process.env.VM_SANDBOX_CHARGES !== "fail";
  }
  await save(payload.kind, payload.id, found.ref, found.amount, ok ? (payload.kind === "charge" ? "paid" : "done") : "failed", found.detail);
  await deliver([{ kind: payload.kind, id: payload.id, status: ok ? (payload.kind === "charge" ? "paid" : "done") : "failed", ref: found.ref, amountPaise: found.amount ?? undefined }]);
}

export const sandbox: PaymentProvider = {
  name: "sandbox",

  async checkout(input) {
    const ref = `sbx_pay_${input.id}`;
    await save("payment", input.id, ref, input.amountPaise, "pending", { returnUrl: input.returnUrl, note: input.note, payer: input.payer, merchant: input.merchant ?? null, expiresAt: input.expiresAt.getTime() });
    return { ref, launch: { kind: "redirect", url: `${appUrl()}/pay/${input.id}` } };
  },

  async status(id) {
    const found = await session("payment", id);
    const viaMandate = found ? null : await session("mandate", id);
    const s = found ?? viaMandate;
    if (!s) return { status: "pending" };
    const expired = Number(s.detail.expiresAt ?? 0) && Date.now() > Number(s.detail.expiresAt) && s.status === "pending";
    const status: PayStatus = s.status === "paid" || s.status === "active" ? "paid" : s.status === "failed" ? "failed" : expired || s.status === "expired" ? "expired" : "pending";
    return { status, amountPaise: s.amount ?? undefined, paymentRef: status === "paid" ? s.ref : undefined };
  },

  async mandate(input) {
    const ref = `sbx_mdt_${input.id}`;
    await save("mandate", input.id, ref, input.firstPaise, "pending", {
      returnUrl: input.returnUrl,
      note: input.note,
      payer: input.payer,
      recurring: input.recurringPaise,
      max: input.maxPaise,
      cycle: input.cycle,
      expiresAt: input.expiresAt.getTime()
    });
    return { ref, launch: { kind: "redirect", url: `${appUrl()}/pay/${input.id}` } };
  },

  async mandateStatus(ref) {
    const [row] = await query<{ status: string }>("SELECT status FROM vm.sandbox_session WHERE kind = 'mandate' AND ref = $1", [ref]);
    const s = row?.status ?? "failed";
    return (s === "active" || s === "paused" || s === "cancelled" || s === "pending" ? s : "failed") as MandateStatus;
  },

  async charge(input) {
    const [mandate] = await query<{ detail: Record<string, unknown> }>("SELECT detail FROM vm.sandbox_session WHERE kind = 'mandate' AND ref = $1", [input.mandateRef]);
    if (!mandate) throw new Error("No such test mandate.");
    if (input.amountPaise > Number(mandate.detail.max ?? 0)) throw new Error("The charge is more than the mandate allows.");
    const ref = `sbx_chg_${input.id}`;
    await save("charge", input.id, ref, input.amountPaise, "pending", { mandateRef: input.mandateRef, note: input.note });
    await enqueue("sandbox.settle", { kind: "charge", id: input.id }, { delaySeconds: settleSeconds() });
    return { ref };
  },

  async chargeStatus(id) {
    const found = await session("charge", id);
    return found?.status === "paid" ? "paid" : found?.status === "failed" ? "failed" : "pending";
  },

  async cancelMandate(ref) {
    const rows = await query<{ id: string; detail: Record<string, unknown>; amount: number | null }>("SELECT id, detail, amount FROM vm.sandbox_session WHERE kind = 'mandate' AND ref = $1", [ref]);
    for (const row of rows) await query("UPDATE vm.sandbox_session SET status = 'cancelled', updated_at = now() WHERE id = $1", [row.id]);
  },

  async refund(input) {
    const ref = `sbx_rfd_${input.refundId}`;
    await save("refund", input.refundId, ref, input.amountPaise, "pending", { paymentId: input.paymentId, reason: input.reason });
    await enqueue("sandbox.settle", { kind: "refund", id: input.refundId }, { delaySeconds: settleSeconds() });
    return { ref };
  },

  async refundStatus(input) {
    const found = await session("refund", input.refundId);
    return found?.status === "done" ? "done" : found?.status === "failed" ? "failed" : "pending";
  },

  async onboard(input) {
    const ref = `sbx_mer_${input.shopId}`;
    await save("merchant", input.shopId, ref, null, "onboarding", { returnUrl: input.returnUrl, name: input.name, phone: input.phone });
    return { ref, url: `${appUrl()}/pay/connect/${input.shopId}` };
  },

  async merchantStatus(ref) {
    const [row] = await query<{ status: string }>("SELECT status FROM vm.sandbox_session WHERE kind = 'merchant' AND ref = $1", [ref]);
    return (row?.status === "active" ? "active" : row?.status === "suspended" ? "suspended" : "onboarding") as MerchantStatus;
  },

  verify(raw, headers) {
    const timestamp = headers.get("x-vm-timestamp") ?? "";
    const signature = headers.get("x-vm-signature") ?? "";
    const age = Math.abs(Date.now() / 1000 - Number(timestamp));
    const expected = Buffer.from(signSandbox(timestamp, raw));
    const given = Buffer.from(signature);
    if (!timestamp || !(age < 600) || expected.length !== given.length || !timingSafeEqual(expected, given)) throw new HttpError(401, "Invalid signature.");
  },

  events(payload) {
    const list = Array.isArray(payload.events) ? (payload.events as ProviderEvent[]) : [];
    return list.filter((e) => e && typeof e.id === "string" && typeof e.kind === "string" && typeof e.eventId === "string");
  }
};
