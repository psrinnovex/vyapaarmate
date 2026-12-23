import { query } from "@/server/db";
import { enqueue } from "@/server/jobs/queue";
import { HttpError } from "@/server/http";
import { commitSystem } from "@/server/sync/service";
import { stopWord } from "@/features/sync/campaigns";
import type { Change, Message, MessageStatus } from "@/features/sync/model";
import { sendWhatsApp } from "./senders";
import { readWebhook, replyId, webhookId, OFFERS_TURNED_OFF, type WaEvents, type WaInbound, type WaStatus } from "./whatsapp";
import { whatsAppIds } from "./whatsapp-settings";

/**
 * What Meta's webhook tells us (app/api/v2/webhooks/whatsapp): how far each message got, and what
 * customers write back. Stored once and handled by a job, so Meta always gets a quick answer.
 * Every change reaches the business's screens live, through the sync events.
 */

type Row = { shop_id: string; data: Record<string, unknown> };

/** Stores a signed webhook body's events (only the parts we use) and queues them. */
export async function receiveWhatsApp(raw: string) {
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid body.");
  }
  const events = readWebhook(payload, whatsAppIds());
  // A template, the number or the account changed: what is kept is Meta's own answer, not the notice.
  if (events.account) await enqueue("whatsapp.check", {});
  const count = events.statuses.length + events.inbound.length + events.stops.length;
  if (!count) return 0;
  const [stored] = await query<{ id: string }>(
    "INSERT INTO vm.webhook (provider, event_id, kind, payload) VALUES ('whatsapp', $1, 'whatsapp', $2) ON CONFLICT (provider, event_id) DO NOTHING RETURNING id",
    [webhookId(raw), JSON.stringify(events)]
  );
  if (stored) await enqueue("whatsapp.event", { webhookId: stored.id }, { dedupe: `whatsapp.event:${stored.id}` });
  return count;
}

/** Job: one webhook's receipts and replies. Each step can run twice without harm. */
export async function whatsappEventJob(payload: { webhookId: string }) {
  const [hook] = await query<{ id: string; payload: WaEvents; handled_at: Date | null }>("SELECT id, payload, handled_at FROM vm.webhook WHERE id = $1 AND provider = 'whatsapp'", [payload.webhookId]);
  if (!hook || hook.handled_at) return;
  for (const status of hook.payload.statuses ?? []) await onStatus(status);
  for (const message of hook.payload.inbound ?? []) await onInbound(message);
  for (const phone of hook.payload.stops ?? []) await stopOffers(phone, await shopsWithOffers(phone));
  await query("UPDATE vm.webhook SET handled_at = now() WHERE id = $1", [hook.id]);
}

async function rowOf(table: string, id: string) {
  const [found] = await query<Row>("SELECT shop_id, data FROM vm.row WHERE tbl = $1 AND id = $2", [table, id]);
  return found ?? null;
}

/** The message of ours a WhatsApp id stands for. */
async function linkOf(wamid: string) {
  const [found] = await query<{ shop_id: string; message_id: string; phone: string }>("SELECT shop_id, message_id, phone FROM vm.wa_message WHERE wamid = $1", [wamid]);
  return found ?? null;
}

const RANK: Partial<Record<MessageStatus, number>> = { QUEUED: 0, SENT: 1, DELIVERED: 2, READ: 3 };
const STATUS = { sent: "SENT", delivered: "DELIVERED", read: "READ", failed: "FAILED" } as const;
const SAID = { SENT: "sent", DELIVERED: "delivered", READ: "read", FAILED: "not delivered" } as const;

/** Sent, delivered, read: a message only moves forward. A failure counts only before delivery. */
async function onStatus(s: WaStatus) {
  const link = await linkOf(s.wamid);
  if (!link) return onTest(s);
  const message = await rowOf("messages", link.message_id);
  if (!message) return;
  const current = message.data.status as MessageStatus;
  const next = STATUS[s.status];
  const moves = next === "FAILED" ? current === "QUEUED" || current === "SENT" : (RANK[next] ?? 0) > (RANK[current] ?? 99);
  if (!moves) return;
  const changes: Change[] = [{ table: "messages", op: "patch", id: link.message_id, patch: { status: next } }];
  // Turned off marketing messages in WhatsApp itself: no more offers from this shop.
  if (s.code === OFFERS_TURNED_OFF && message.data.customerId) changes.push({ table: "customers", op: "patch", id: String(message.data.customerId), patch: { offers: false } });
  const what = message.data.kind === "offer" || message.data.kind === "reminder" ? "offer" : "update";
  await commitSystem(link.shop_id, "message.status", `WhatsApp ${what} ${SAID[next]}`, changes, "whatsapp");
}

/** The test message an Admin sent from Settings: its receipts show there. */
async function onTest(s: WaStatus) {
  await query(
    `UPDATE vm.platform_setting SET value = jsonb_set(value, '{test}', value->'test' || $2::jsonb)
      WHERE key = 'whatsapp-status' AND value#>>'{test,wamid}' = $1 AND NOT (value#>>'{test,status}' = 'read' OR (value#>>'{test,status}' = 'delivered' AND $3 = 'sent'))`,
    [s.wamid, JSON.stringify({ status: s.status, ...(s.code ? { code: s.code } : {}) }), s.status]
  );
}

/** This number's customer record at a business. */
async function customerAt(shopId: string, phone: string) {
  const [found] = await query<Row>("SELECT shop_id, data FROM vm.row WHERE tbl = 'customers' AND shop_id = $1 AND data->>'phone' = $2 LIMIT 1", [shopId, phone]);
  return found ?? null;
}

const shopName = async (shopId: string) => String((await rowOf("shops", shopId))?.data.name ?? "this shop");

/**
 * A free-form answer, sent by a job of its own; the customer has just written, so WhatsApp's 24-hour
 * window is open. `once` is the job's dedupe key, so an answer goes once however the replies race.
 */
async function answer(phone: string, text: string, once: string) {
  await enqueue("whatsapp.answer", { phone, text }, { dedupe: `wa.answer:${once}` });
}

/** Job: sends one answer. */
export async function answerJob(payload: { phone: string; text: string }) {
  await sendWhatsApp(payload.phone, payload.text);
}

const shopsWithOffers = async (phone: string) =>
  (await query<{ shop_id: string }>("SELECT DISTINCT shop_id FROM vm.row WHERE tbl = 'customers' AND data->>'phone' = $1 AND (data->>'offers')::boolean IS TRUE", [phone])).map((r) => r.shop_id);

async function stopOffers(phone: string, shops: string[]) {
  for (const shopId of shops) {
    const customer = await customerAt(shopId, phone);
    if (!customer || !customer.data.offers) continue;
    await commitSystem(shopId, "customer.offers", `${String(customer.data.name)} stopped offers on WhatsApp`, [{ table: "customers", op: "patch", id: String(customer.data.id), patch: { offers: false } }], "whatsapp");
  }
}

/**
 * A customer wrote to us. The business is the one whose message they answered, or else the last one
 * that wrote to this number in the past 30 days. STOP ends offers (from that business; from every
 * business when we can't tell which), START brings them back, and anything else is a reply the
 * business sees on its screens, with a push to its phones.
 */
async function onInbound(m: WaInbound) {
  const quoted = m.replyTo ? await linkOf(m.replyTo) : null;
  // WhatsApp hides the number of someone with a username: the message they answered tells us.
  const phone = m.phone ?? quoted?.phone;
  if (!phone) return;
  const [recent] = quoted
    ? [quoted]
    : await query<{ shop_id: string; message_id: string }>("SELECT shop_id, message_id FROM vm.wa_message WHERE phone = $1 AND created_at > now() - interval '30 days' ORDER BY created_at DESC LIMIT 1", [phone]);
  const word = stopWord(m.text);

  if (word === "stop") {
    const where = quoted ? [quoted.shop_id] : await shopsWithOffers(phone);
    await stopOffers(phone, where);
    const from = where.length === 1 ? await shopName(where[0]) : "shops on VyapaarMate";
    await answer(phone, `You won't get offers from ${from} on WhatsApp again. Order updates still come. Reply START to get offers again.`, m.wamid);
    return;
  }

  if (word === "start") {
    const customer = recent ? await customerAt(recent.shop_id, phone) : null;
    if (!recent || !customer) return answer(phone, "To get a shop's offers again, reply START to a message from that shop.", m.wamid);
    if (!customer.data.offers) {
      await commitSystem(recent.shop_id, "customer.offers", `${String(customer.data.name)} asked for offers on WhatsApp again`, [{ table: "customers", op: "patch", id: String(customer.data.id), patch: { offers: true } }], "whatsapp");
    }
    await answer(phone, `You'll get offers from ${await shopName(recent.shop_id)} on WhatsApp again. Reply STOP to stop them.`, m.wamid);
    return;
  }

  // A reply: kept on the customer's thread at that business.
  if (!recent) return;
  const customer = await customerAt(recent.shop_id, phone);
  if (!customer) return;
  const answered = await rowOf("messages", recent.message_id);
  const id = replyId(m.wamid);
  if (await rowOf("messages", id)) return;
  const reply: Message = {
    id,
    shopId: recent.shop_id,
    customerId: String(customer.data.id),
    orderId: (answered?.data.orderId as string | null) ?? null,
    kind: "reply",
    text: m.text,
    status: "RECEIVED",
    at: m.at,
    ...(answered?.data.campaignId ? { campaignId: String(answered.data.campaignId), campaignName: String(answered.data.campaignName ?? "") } : {})
  };
  const name = String(customer.data.name);
  await commitSystem(recent.shop_id, "message.reply", `${name} replied on WhatsApp`, [{ table: "messages", op: "put", id, row: reply }], "whatsapp");
  await enqueue(
    "push.send",
    { to: { shopStaff: recent.shop_id }, title: `${name} replied on WhatsApp`, body: m.text.slice(0, 140), data: reply.orderId ? { orderId: reply.orderId } : { url: "/campaigns" } },
    { shopId: recent.shop_id, dedupe: `push:reply:${id}` }
  );
  // Once a day per business (Kolkata date): the number is VyapaarMate's, so say how to reach the shop itself.
  const shop = await rowOf("shops", recent.shop_id);
  const shopPhone = String(shop?.data.phone ?? "");
  const reach = /^[6-9]\d{9}$/.test(shopPhone) ? ` To talk to them, call ${shopPhone}.` : "";
  const today = new Date(m.at + 330 * 60_000).toISOString().slice(0, 10);
  await answer(phone, `${String(shop?.data.name ?? "The shop")} got your message.${reach}`, `${recent.shop_id}:${phone}:${today}`);
}
