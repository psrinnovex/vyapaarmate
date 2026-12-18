import { query } from "@/server/db";
import { supportAlertEmail, teamInviteEmail } from "@/server/notify/email";
import { sendEmail, sendWhatsApp } from "@/server/notify/senders";
import { sendPush, type PushMessage } from "@/server/notify/push";
import { storage } from "@/server/media/storage";
import { commitSystem } from "@/server/sync/service";
import type { Job } from "./queue";

/** What each kind of job does. A handler throws to be tried again later. */

type Row = Record<string, unknown>;

async function row(table: string, id: string) {
  const [found] = await query<{ shop_id: string; data: Row }>("SELECT shop_id, data FROM vm.row WHERE tbl = $1 AND id = $2", [table, id]);
  return found ?? null;
}

/** A WhatsApp update to a customer; the message's status changes live on the business's screens. */
async function messageSend(job: Job) {
  const message = await row("messages", String(job.payload.messageId));
  if (!message || message.data.status !== "QUEUED") return;
  const customer = await row("customers", String(message.data.customerId));
  const phone = String(customer?.data.phone ?? "");
  if (!/^[6-9]\d{9}$/.test(phone)) {
    await commitSystem(message.shop_id, "message.status", "WhatsApp update not sent: no valid number", [{ table: "messages", op: "patch", id: String(message.data.id), patch: { status: "FAILED" } }], "whatsapp");
    return;
  }
  const { sent } = await sendWhatsApp(phone, String(message.data.text));
  if (!sent) {
    // WhatsApp isn't set up on this site: the shop sees "Not sent" and a button to send it from its phone.
    await commitSystem(message.shop_id, "message.status", "WhatsApp update not sent: send it from your phone", [{ table: "messages", op: "patch", id: String(message.data.id), patch: { status: "FAILED" } }], "whatsapp");
    return;
  }
  await commitSystem(message.shop_id, "message.status", "WhatsApp update sent", [{ table: "messages", op: "patch", id: String(message.data.id), patch: { status: "SENT" } }], "whatsapp");
}

/** After the last try, the message shows as not sent, so the business can call instead. */
export async function onGiveUp(job: Job) {
  if (job.kind !== "message.send") return;
  const message = await row("messages", String(job.payload.messageId));
  if (message && message.data.status === "QUEUED") {
    await commitSystem(message.shop_id, "message.status", "WhatsApp update could not be sent", [{ table: "messages", op: "patch", id: String(message.data.id), patch: { status: "FAILED" } }], "whatsapp");
  }
}

async function pushSend(job: Job) {
  await sendPush(job.payload as unknown as PushMessage);
}

/**
 * A paid plan (Cashfree). Our server creates plan orders with the business and plan in the order
 * tags and the price it worked out; Cashfree signs the callback that echoes them, so the plan
 * changes only when the paid amount is the full order amount, in rupees.
 */
/** Cashfree callbacks stored by the older route: read them the new way. */
async function cashfreeWebhook(job: Job) {
  const [hook] = await query<{ id: string; payload: Row; handled_at: Date | null }>("SELECT id, payload, handled_at FROM vm.webhook WHERE id = $1", [job.payload.webhookId]);
  if (!hook || hook.handled_at) return;
  const { cashfree } = await import("@/server/payments/cashfree");
  const { forPlatform, handle } = await import("@/server/payments/events");
  for (const event of forPlatform(cashfree.events(hook.payload))) await handle(event);
  await query("UPDATE vm.webhook SET handled_at = now() WHERE id = $1", [hook.id]);
}

/** Old log entries, used codes and sessions, failed uploads. Runs daily. */
async function retention() {
  const days = Number(process.env.VM_EVENT_DAYS ?? 30);
  // Devices further behind than this reload instead of catching up.
  await query(
    `WITH pruned AS (DELETE FROM vm.event WHERE created_at < now() - make_interval(days => $1) RETURNING shop_id, seq)
     UPDATE vm.shop_head h SET floor = GREATEST(h.floor, p.top) FROM (SELECT shop_id, max(seq) AS top FROM pruned GROUP BY shop_id) p WHERE h.shop_id = p.shop_id`,
    [days]
  );
  await query("DELETE FROM vm.mutation WHERE created_at < now() - make_interval(days => $1)", [days]);
  await query("DELETE FROM vm.session WHERE expires_at < now()");
  await query("DELETE FROM vm.otp WHERE created_at < now() - interval '1 day'");
  await query("DELETE FROM vm.attempt WHERE at < now() - interval '1 day'");
  await query("DELETE FROM vm.mitra_use WHERE at < now() - interval '62 days'").catch(() => undefined);
  await query("DELETE FROM vm.reset_token WHERE expires_at < now() - interval '1 day'");
  await query("DELETE FROM vm.job WHERE status = 'done' AND done_at < now() - interval '7 days'");
  // System health: who hit a problem (30 days), per-minute metrics (14 days), instances gone quiet.
  await query("DELETE FROM vm.issue_hit WHERE at < now() - interval '30 days'").catch(() => undefined);
  await query("DELETE FROM vm.metric WHERE bucket < now() - interval '14 days'").catch(() => undefined);
  await query("DELETE FROM vm.instance WHERE seen_at < now() - interval '1 day'").catch(() => undefined);
  // Problems nobody has hit for 90 days, and one-offs after 30, leave the list.
  await query("DELETE FROM vm.issue WHERE (last_seen < now() - interval '90 days') OR (hits < 3 AND last_seen < now() - interval '30 days')").catch(() => undefined);
  const stale = await query<{ id: string; original_key: string }>("SELECT id, original_key FROM vm.media WHERE status IN ('pending', 'failed') AND created_at < now() - interval '1 day' LIMIT 500");
  for (const media of stale) {
    await storage().remove("private", media.original_key).catch(() => undefined);
    await query("UPDATE vm.media SET status = 'deleted' WHERE id = $1", [media.id]);
  }
  // After a secrets key change, keys still sealed with the old one are sealed with the new one.
  await (await import("@/server/reseal")).resealOld();
}

/**
 * Tells the support team a ticket is waiting, by email to VM_SUPPORT_ALERT_EMAIL, else the company's
 * own address. The console shows it live; this reaches whoever isn't looking at it.
 */
async function supportAlert(job: Job) {
  const { COMPANY } = await import("@/features/company");
  const to = process.env.VM_SUPPORT_ALERT_EMAIL?.trim() || COMPANY.email;
  if (!to) return console.warn("[support] no VM_SUPPORT_ALERT_EMAIL or company email set: ticket alert not sent");
  const { appUrl } = await import("@/server/payments/provider");
  const p = job.payload as { ticketId: string; subject: string; from: string; priority: string; reason?: string | null };
  await sendEmail(to, supportAlertEmail({ ...p, url: `${appUrl()}/admin/support/${encodeURIComponent(p.ticketId)}` }));
}

/** Tells someone they were added to a business's team. */
/** A team invite: on WhatsApp to a mobile number, or an email for someone added without one. */
async function teamInvite(job: Job) {
  const p = job.payload as Record<string, string>;
  if (p.email) {
    await sendEmail(p.email, teamInviteEmail({ name: p.name, by: p.by, shop: p.shop, job: p.job, url: p.url }));
    return;
  }
  await sendWhatsApp(String(p.phone), String(p.text));
}

export const handlers: Record<string, (job: Job) => Promise<void>> = {
  "message.send": messageSend,
  "team.invite": teamInvite,
  "support.alert": supportAlert,
  "push.send": pushSend,
  "webhook.cashfree": cashfreeWebhook,
  retention,
  // Plans and payments (docs/billing.md)
  "payments.event": async (job) => (await import("@/server/payments/events")).eventJob(job.payload as { webhookId: string }),
  "payments.refundOrder": async (job) => (await import("@/server/payments/orders")).refundForOrder(String(job.payload.orderId), String(job.payload.reason ?? "Order cancelled")),
  "payments.refund": async (job) => (await import("@/server/payments/orders")).refundJob(job.payload as { orderPaymentId: string; reason: string }),
  "payments.refundCheck": async (job) => (await import("@/server/payments/orders")).refundCheckJob(job.payload as { orderPaymentId: string; tries: number }),
  "payments.checkOrder": async (job) => (await import("@/server/payments/orders")).checkOrderJob(job.payload as { orderPaymentId: string; tries?: number }),
  "sandbox.deliver": async (job) => (await import("@/server/payments/sandbox")).deliverJob(job.payload as never),
  "sandbox.settle": async (job) => (await import("@/server/payments/sandbox")).settleJob(job.payload as { kind: "charge" | "refund"; id: string }),
  "billing.notify": async (job) => (await import("@/server/billing/service")).notifyJob(job.payload as { shopId: string; title: string; body: string; url?: string }),
  "billing.tick": async () => void (await (await import("@/server/billing/service")).tick()),
  "billing.registered": async (job) => void (await (await import("@/server/billing/service")).grantFounding(String(job.payload.shopId))),
  "billing.approved": async (job) => {
    // Businesses that registered before places were given on registering get theirs here.
    await (await import("@/server/billing/service")).grantFounding(String(job.payload.shopId));
    // Opens the order fees balance with its welcome credit, shown to the owner at once.
    await (await import("@/server/billing/fees")).syncOrderFees(String(job.payload.shopId), null);
  },
  "billing.sync": async (job) => (await import("@/server/billing/service")).syncShop(String(job.payload.shopId)),
  // Translations for every screen, made before anyone asks (server/i18n); carries on in the next run if time runs out.
  "i18n.fill": async () => {
    const { left } = await (await import("@/server/i18n/translate")).fillCatalog({ deadlineMs: 35_000 });
    if (left > 0) await (await import("./queue")).enqueue("i18n.fill", {}, { dedupe: `i18n.fill:${Date.now()}`, delaySeconds: 30 });
  },
  "fees.sync": async (job) => void (await (await import("@/server/billing/fees")).syncOrderFees(String(job.payload.shopId), job.payload.orderId ? String(job.payload.orderId) : null))
};
