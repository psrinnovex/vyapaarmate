import { query } from "@/server/db";
import { adminAlertEmail, supportAlertEmail, teamInviteEmail } from "@/server/notify/email";
import { sendEmail, sendWhatsAppTemplate } from "@/server/notify/senders";
import { WhatsAppRefused } from "@/server/notify/graph";
import { OFFERS_TURNED_OFF, templateKind } from "@/server/notify/whatsapp";
import { PRE_MONTHS } from "@/features/launch";
import { nextSendWindow, quietHours } from "@/features/sync/campaigns";
import { sendPush, type PushMessage } from "@/server/notify/push";
import { storage } from "@/server/media/storage";
import { commitSystem } from "@/server/sync/service";
import type { Change } from "@/features/sync/model";
import { enqueue, RunLater, type Job } from "./queue";

/** What each kind of job does. A handler throws to be tried again later. */

type Row = Record<string, unknown>;

async function row(table: string, id: string) {
  const [found] = await query<{ shop_id: string; data: Row }>("SELECT shop_id, data FROM vm.row WHERE tbl = $1 AND id = $2", [table, id]);
  return found ?? null;
}

/**
 * A WhatsApp message to a customer (an order update, a reminder, a campaign's offer), in the
 * business's name; its status changes live on the business's screens. Offers are checked again at
 * the moment they go: only to a customer who still agrees, and never between 9 pm and 7 am.
 */
async function messageSend(job: Job): Promise<void> {
  const message = await row("messages", String(job.payload.messageId));
  if (!message || message.data.status !== "QUEUED") return;
  const id = String(message.data.id);
  const kind = templateKind(String(message.data.kind));
  const mark = async (status: string, summary: string, more: Change[] = []) => {
    await commitSystem(message.shop_id, "message.status", summary, [{ table: "messages", op: "patch", id, patch: { status } }, ...more], "whatsapp");
  };
  const customer = await row("customers", String(message.data.customerId));
  const phone = String(customer?.data.phone ?? "");
  if (!/^[6-9]\d{9}$/.test(phone)) return mark("FAILED", "WhatsApp message not sent: no valid number");
  if (kind === "offer") {
    // A STOP since it was queued wins.
    if (!customer?.data.offers) return mark("CANCELLED", "Offer not sent: the customer stopped offers");
    if (quietHours(Date.now())) throw new RunLater(nextSendWindow(Date.now()));
  }
  const shop = await row("shops", message.shop_id);
  let result: { id: string | null; sent: boolean };
  try {
    result = await sendWhatsAppTemplate(phone, kind, String(shop?.data.name ?? ""), String(message.data.text));
  } catch (error) {
    if (!(error instanceof WhatsAppRefused)) throw error;
    // Turned off in WhatsApp itself: no more offers from this shop until they agree again.
    const off: Change[] = error.code === OFFERS_TURNED_OFF && customer ? [{ table: "customers", op: "patch", id: String(customer.data.id), patch: { offers: false } }] : [];
    return mark("FAILED", error.code === OFFERS_TURNED_OFF ? "Offer not sent: the customer turned off offers in WhatsApp" : "WhatsApp message not sent: WhatsApp refused it", off);
  }
  // WhatsApp isn't set up on this site: the shop sees "Not sent" and a button to send it from its phone.
  if (!result.sent) return mark("FAILED", "WhatsApp message not sent: send it from your phone");
  if (result.id) await query("INSERT INTO vm.wa_message (wamid, shop_id, message_id, phone) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [result.id, message.shop_id, id, phone]);
  // A receipt that came in first has already moved it on.
  const latest = await row("messages", id);
  if (latest?.data.status === "QUEUED") await mark("SENT", kind === "offer" ? "WhatsApp offer sent" : "WhatsApp update sent");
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
  await query("DELETE FROM vm.audit WHERE at < now() - interval '1 year'").catch(() => undefined);
  // Pre-registrations go after the months the privacy notice promises.
  await query("DELETE FROM vm.preregistration WHERE created_at < now() - make_interval(months => $1)", [PRE_MONTHS]).catch(() => undefined);
  await query("DELETE FROM vm.reset_token WHERE expires_at < now() - interval '1 day'");
  await query("DELETE FROM vm.job WHERE status = 'done' AND done_at < now() - interval '7 days'");
  // WhatsApp receipts and replies hold customers' numbers: kept only as long as they are needed.
  await query("DELETE FROM vm.webhook WHERE provider = 'whatsapp' AND handled_at < now() - interval '7 days'").catch(() => undefined);
  await query("DELETE FROM vm.wa_message WHERE created_at < now() - interval '60 days'").catch(() => undefined);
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
  // How our WhatsApp stands with Meta: templates, limits, the token's last day.
  await enqueue("whatsapp.check", {}, { dedupe: `whatsapp.check:day:${new Date().toISOString().slice(0, 10)}` });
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
  await notice(String(p.phone), p.shop || "VyapaarMate", String(p.text));
}

/** A WhatsApp notice to one person. One that WhatsApp won't deliver (not on WhatsApp) isn't tried again. */
async function notice(phone: string, from: string, text: string) {
  try {
    await sendWhatsAppTemplate(phone, "update", from, text);
  } catch (error) {
    if (!(error instanceof WhatsAppRefused)) throw error;
    console.warn(`[whatsapp] a notice was refused with error ${error.code}`);
  }
}

/** A notice from VyapaarMate itself: to an owner about their plan, or the team's reply to a complaint from the public form. */
async function supportContact(job: Job) {
  const p = job.payload as { phone: string; text: string };
  await notice(String(p.phone), "VyapaarMate", String(p.text));
}

/** An Admin is told that payment settings changed (server/admin/platform.ts queues one job per Admin). */
async function adminAlert(job: Job) {
  const p = job.payload as { accountId: string; title: string; body: string };
  const [admin] = await query<{ email: string | null }>("SELECT email FROM vm.account WHERE id = $1 AND role = 'admin' AND disabled_at IS NULL", [p.accountId]);
  if (!admin?.email) return;
  const { appUrl } = await import("@/server/payments/provider");
  await sendEmail(admin.email, adminAlertEmail({ title: p.title, body: p.body, url: `${appUrl()}/admin/settings` }));
}

export const handlers: Record<string, (job: Job) => Promise<void>> = {
  "message.send": messageSend,
  "whatsapp.event": async (job) => (await import("@/server/notify/whatsapp-inbox")).whatsappEventJob(job.payload as { webhookId: string }),
  "whatsapp.answer": async (job) => (await import("@/server/notify/whatsapp-inbox")).answerJob(job.payload as { phone: string; text: string }),
  "whatsapp.check": async () => (await import("@/server/admin/whatsapp")).checkJob(),
  "team.invite": teamInvite,
  "support.alert": supportAlert,
  "support.contact": supportContact,
  "admin.alert": adminAlert,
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
