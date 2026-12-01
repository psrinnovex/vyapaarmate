import { query } from "@/server/db";
import { sendWhatsApp } from "@/server/notify/senders";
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
  await sendWhatsApp(phone, String(message.data.text));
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
async function cashfreeWebhook(job: Job) {
  const [hook] = await query<{ id: string; kind: string; payload: Row; handled_at: Date | null }>("SELECT id, kind, payload, handled_at FROM vm.webhook WHERE id = $1", [job.payload.webhookId]);
  if (!hook || hook.handled_at) return;
  const data = (hook.payload.data ?? {}) as { order?: { order_id?: string; order_amount?: number; order_currency?: string; order_tags?: Record<string, string> }; payment?: { payment_status?: string; payment_amount?: number; cf_payment_id?: string | number } };
  const tags = data.order?.order_tags ?? {};
  if (hook.kind === "PAYMENT_SUCCESS_WEBHOOK" && data.payment?.payment_status === "SUCCESS" && tags.kind === "plan" && tags.shopId && (tags.plan === "STARTER" || tags.plan === "PRO")) {
    const paid = Math.round(Number(data.payment.payment_amount ?? 0) * 100);
    const asked = Math.round(Number(data.order?.order_amount ?? -1) * 100);
    if (paid <= 0 || asked !== paid || (data.order?.order_currency ?? "INR") !== "INR") {
      console.error(`[cashfree] plan payment ${data.order?.order_id} paid ${paid} of ${asked}; plan not changed.`);
      await query("UPDATE vm.webhook SET handled_at = now() WHERE id = $1", [hook.id]);
      return;
    }
    await commitSystem(tags.shopId, "shop.plan", `${tags.plan === "PRO" ? "Pro" : "Starter"} plan paid`, [{ table: "shops", op: "patch", id: tags.shopId, patch: { plan: tags.plan } }], "cashfree");
  }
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
  await query("DELETE FROM vm.reset_token WHERE expires_at < now() - interval '1 day'");
  await query("DELETE FROM vm.job WHERE status = 'done' AND done_at < now() - interval '7 days'");
  const stale = await query<{ id: string; original_key: string }>("SELECT id, original_key FROM vm.media WHERE status IN ('pending', 'failed') AND created_at < now() - interval '1 day' LIMIT 500");
  for (const media of stale) {
    await storage().remove("private", media.original_key).catch(() => undefined);
    await query("UPDATE vm.media SET status = 'deleted' WHERE id = $1", [media.id]);
  }
}

/** Tells someone they were added to a business's team. */
async function teamInvite(job: Job) {
  await sendWhatsApp(String(job.payload.phone), String(job.payload.text));
}

export const handlers: Record<string, (job: Job) => Promise<void>> = {
  "message.send": messageSend,
  "team.invite": teamInvite,
  "push.send": pushSend,
  "webhook.cashfree": cashfreeWebhook,
  retention
};
