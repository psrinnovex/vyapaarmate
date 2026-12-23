/**
 * WhatsApp end to end against a local Postgres, with Meta's API stood in by a fake fetch:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/notify/whatsapp-inbox.test.ts
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { runJobs } from "../jobs/run";
import { pull, push, snapshot } from "../sync/service";
import type { Grant } from "../sync/visibility";
import { receiveWhatsApp, whatsappEventJob } from "./whatsapp-inbox";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-wa" };
const IST = 330 * 60_000;
// Tomorrow in Kolkata, so a scheduled time is still ahead of the database's clock.
const day = (Math.floor((Date.now() + IST) / 86_400_000) + 1) * 86_400_000 - IST;
const NOON = day + 12 * 3_600_000;
const NIGHT = day + 23 * 3_600_000;
let n = 0;
const mid = () => `wa${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}xx`;

const sent: { to: string; body: Record<string, unknown> }[] = [];
let wamids = 0;
const realFetch = globalThis.fetch;
const realNow = Date.now;

/** Runs with the clock at a set time, as quiet hours read it. */
async function at<T>(time: number, run: () => Promise<T>) {
  const start = realNow();
  Date.now = () => time + (realNow() - start);
  try {
    return await run();
  } finally {
    Date.now = realNow;
  }
}

function webhook(value: Record<string, unknown>) {
  return JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "111" }, ...value } }] }] });
}

async function messages(campaignId: string) {
  return query<{ id: string; customer: string; status: string }>("SELECT id, data->>'customerId' AS customer, data->>'status' AS status FROM vm.row WHERE tbl = 'messages' AND data->>'campaignId' = $1 AND data->>'kind' = 'offer' ORDER BY 2", [campaignId]);
}

async function offers(customerId: string) {
  const [row] = await query<{ offers: boolean }>("SELECT (data->>'offers')::boolean AS offers FROM vm.row WHERE tbl = 'customers' AND id = $1", [customerId]);
  return row.offers;
}

async function campaign(args: Record<string, unknown>, grant = owner) {
  const id = mid();
  const [result] = await push(grant, [{ id, name: "campaign.send", args: { shopId: "s_sai", name: "Saturday breakfast", audience: "everyone", text: "10% off idli and vada before 10 am", ...args }, at: Date.now() }]);
  return { result, campaignId: `cp_${id}` };
}

const texts = () => sent.filter((s) => s.body.type === "text").map((s) => String((s.body.text as { body: string }).body));

describe("WhatsApp for every business", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  let phone3 = "";
  let phone4 = "";
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    // Two customers agreed to offers; nobody else did.
    await query("UPDATE vm.row SET data = jsonb_set(data, '{offers}', to_jsonb(id IN ('c_s_sai_3', 'c_s_sai_4'))) WHERE tbl = 'customers' AND shop_id = 's_sai'");
    [{ phone: phone3 }, { phone: phone4 }] = await query<{ phone: string }>("SELECT data->>'phone' AS phone FROM vm.row WHERE tbl = 'customers' AND id IN ('c_s_sai_3', 'c_s_sai_4') ORDER BY id");
    Object.assign(process.env, { VM_MSG_DRIVER: "whatsapp", WHATSAPP_PHONE_NUMBER_ID: "111", WHATSAPP_ACCESS_TOKEN: "token", WHATSAPP_APP_SECRET: "app-secret", VM_PUSH_DRIVER: "log" });
    globalThis.fetch = (async (target: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      sent.push({ to: String(body.to), body });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.out${++wamids}` }] }), { status: 200 });
    }) as typeof fetch;
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("a campaign goes in the offer template to customers who agreed, and receipts move it on live", async () => {
    const { result, campaignId } = await at(NOON, () => campaign({}));
    assert.equal(result.ok, true, result.error);
    const cursor = (await snapshot(owner, { shops: ["s_sai"] })).heads.s_sai;
    await at(NOON, () => runJobs({ deadlineMs: 10_000 }));
    const list = await messages(campaignId);
    assert.deepEqual(list.map((m) => [m.customer, m.status]), [["c_s_sai_3", "SENT"], ["c_s_sai_4", "SENT"]]);
    const templates = sent.filter((s) => s.body.type === "template");
    assert.equal(templates.length, 2);
    assert.deepEqual(new Set(templates.map((s) => s.to)), new Set([`91${phone3}`, `91${phone4}`]));
    const template = templates[0].body.template as { name: string; components: { parameters: { text: string }[] }[] };
    assert.equal(template.name, "vyapaarmate_offer");
    assert.equal(template.components[0].parameters[1].text, "10% off idli and vada before 10 am");

    // Delivered, read, then a late "sent": it ends as read.
    const [link] = await query<{ wamid: string; message_id: string }>("SELECT wamid, message_id FROM vm.wa_message WHERE phone = $1", [phone3]);
    const receipt = (status: string) => ({ id: link.wamid, status, timestamp: "1766120000", recipient_id: `91${phone3}` });
    assert.equal(await receiveWhatsApp(webhook({ statuses: [receipt("delivered"), receipt("read")] })), 2);
    await receiveWhatsApp(webhook({ statuses: [receipt("sent")] }));
    await runJobs({ deadlineMs: 10_000 });
    const [after3] = await query<{ status: string }>("SELECT data->>'status' AS status FROM vm.row WHERE tbl = 'messages' AND id = $1", [link.message_id]);
    assert.equal(after3.status, "READ");
    const seen = await pull(owner, { s_sai: cursor });
    assert.ok(seen.shops.s_sai.events.some((e) => e.kind === "message.status" && e.summary === "WhatsApp offer read"), "the business sees it read, live");
  });

  test("the same webhook sent twice is handled once, and unsigned or foreign ones do nothing", async () => {
    const raw = webhook({ statuses: [{ id: "wamid.unknown", status: "read", recipient_id: `91${phone3}` }] });
    await receiveWhatsApp(raw);
    await receiveWhatsApp(raw);
    const [{ count }] = await query<{ count: number }>("SELECT count(*)::int AS count FROM vm.webhook WHERE provider = 'whatsapp' AND payload::text LIKE '%wamid.unknown%'");
    assert.equal(count, 1);
    const other = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "999" }, statuses: [{ id: "x", status: "read", recipient_id: `91${phone3}` }] } }] }] });
    assert.equal(await receiveWhatsApp(other), 0);

    const { GET, POST } = await import("@/app/api/v2/webhooks/whatsapp/route");
    const post = (body: string, signature?: string) =>
      POST(new Request("http://localhost/api/v2/webhooks/whatsapp", { method: "POST", body, headers: signature ? { "x-hub-signature-256": signature } : {} }));
    assert.equal((await post(raw)).status, 401);
    assert.equal((await post(raw, "sha256=00")).status, 401);
    const good = await post(raw, `sha256=${createHmac("sha256", "app-secret").update(raw).digest("hex")}`);
    assert.equal(good.status, 200);
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "verify-me";
    const verify = (token: string) => GET(new Request(`http://localhost/api/v2/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=12345`));
    const ok = await verify("verify-me");
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "12345");
    assert.equal((await verify("wrong")).status, 403);
  });

  test("STOP ends offers from that shop at once, even for a campaign already queued, and START brings them back", async () => {
    const { campaignId } = await at(NOON, () => campaign({ name: "Sunday special" }));
    const [link] = await query<{ wamid: string }>("SELECT wamid FROM vm.wa_message WHERE phone = $1 ORDER BY created_at LIMIT 1", [phone3]);
    await receiveWhatsApp(webhook({ messages: [{ id: "wamid.in.stop", from: `91${phone3}`, timestamp: "1766120100", type: "text", text: { body: "STOP" }, context: { id: link.wamid } }] }));
    // The STOP is handled before the queued offers go (in one run they would go side by side).
    const [hook] = await query<{ id: string }>("SELECT id::text FROM vm.webhook WHERE provider = 'whatsapp' ORDER BY id DESC LIMIT 1");
    await whatsappEventJob({ webhookId: hook.id });
    await at(NOON, () => runJobs({ deadlineMs: 10_000 }));
    assert.equal(await offers("c_s_sai_3"), false);
    assert.deepEqual((await messages(campaignId)).map((m) => [m.customer, m.status]), [["c_s_sai_3", "CANCELLED"], ["c_s_sai_4", "SENT"]]);
    assert.ok(texts().some((t) => t.startsWith("You won't get offers from Sri Sai Tiffins")), texts().join("\n"));

    await receiveWhatsApp(webhook({ messages: [{ id: "wamid.in.start", from: `91${phone3}`, timestamp: "1766120200", type: "text", text: { body: "start" } }] }));
    await runJobs({ deadlineMs: 10_000 });
    assert.equal(await offers("c_s_sai_3"), true);
    assert.ok(texts().some((t) => t.startsWith("You'll get offers from Sri Sai Tiffins")));
  });

  test("a reply reaches the business live with a push, and the shop's number is given once a day", async () => {
    const [link] = await query<{ wamid: string; message_id: string }>("SELECT wamid, message_id FROM vm.wa_message WHERE phone = $1 ORDER BY created_at LIMIT 1", [phone4]);
    const [answered] = await query<{ campaign: string }>("SELECT data->>'campaignId' AS campaign FROM vm.row WHERE tbl = 'messages' AND id = $1", [link.message_id]);
    const before = texts().length;
    const reply = (id: string, body: string, ts: string) => webhook({ messages: [{ id, from: `91${phone4}`, timestamp: ts, type: "text", text: { body }, context: { id: link.wamid } }] });
    await receiveWhatsApp(reply("wamid.in.r1", "Is it on Sunday too", "1766120300"));
    await receiveWhatsApp(reply("wamid.in.r2", "And for parcels", "1766120400"));
    await runJobs({ deadlineMs: 10_000 });
    const replies = await query<{ text: string; status: string; campaign: string }>(
      "SELECT data->>'text' AS text, data->>'status' AS status, data->>'campaignId' AS campaign FROM vm.row WHERE tbl = 'messages' AND data->>'kind' = 'reply' AND data->>'customerId' = 'c_s_sai_4' ORDER BY (data->>'at')::bigint"
    );
    assert.deepEqual(replies.map((r) => [r.text, r.status, r.campaign]), [["Is it on Sunday too", "RECEIVED", answered.campaign], ["And for parcels", "RECEIVED", answered.campaign]]);
    const pushes = await query<{ title: string }>("SELECT payload->>'title' AS title FROM vm.job WHERE kind = 'push.send' AND dedupe LIKE 'push:reply:%'");
    assert.equal(pushes.length, 2);
    const answers = texts().slice(before);
    assert.equal(answers.length, 1, answers.join("\n"));
    assert.match(answers[0], /^Sri Sai Tiffins got your message/);
  });

  test("a customer whose number WhatsApp hides still reaches the shop by answering its message, and turning offers off in WhatsApp counts", async () => {
    const [link] = await query<{ wamid: string }>("SELECT wamid FROM vm.wa_message WHERE phone = $1 ORDER BY created_at LIMIT 1", [phone4]);
    const hidden = (id: string, body: string, context?: object) => webhook({ messages: [{ id, from_user_id: "IN.1349", timestamp: "1766120500", type: "text", text: { body }, ...(context ? { context } : {}) }] });
    await receiveWhatsApp(hidden("wamid.in.h1", "Please keep it warm", { id: link.wamid }));
    await receiveWhatsApp(hidden("wamid.in.h2", "Nobody can tell who this is"));
    await runJobs({ deadlineMs: 10_000 });
    const texts = (await query<{ text: string }>("SELECT data->>'text' AS text FROM vm.row WHERE tbl = 'messages' AND data->>'kind' = 'reply' AND data->>'customerId' = 'c_s_sai_4'")).map((r) => r.text);
    assert.ok(texts.includes("Please keep it warm"));
    assert.ok(!texts.includes("Nobody can tell who this is"));

    assert.equal(await offers("c_s_sai_4"), true);
    const preference = (value: string, at: number) =>
      JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "user_preferences", value: { metadata: { phone_number_id: "111" }, user_preferences: [{ wa_id: `91${phone4}`, category: "marketing_messages", value, timestamp: at }] } }] }] });
    await receiveWhatsApp(preference("stop", 1));
    await receiveWhatsApp(preference("resume", 2));
    await runJobs({ deadlineMs: 10_000 });
    assert.equal(await offers("c_s_sai_4"), false);
    await query("UPDATE vm.row SET data = jsonb_set(data, '{offers}', 'true') WHERE tbl = 'customers' AND id = 'c_s_sai_4'");
  });

  test("offers wait for 7 am at night, a scheduled campaign waits for its time and can be stopped, staff can't send", async () => {
    const night = await at(NIGHT, () => campaign({ name: "Late offer" }));
    assert.equal(night.result.ok, true, night.result.error);
    await at(NIGHT, () => runJobs({ deadlineMs: 10_000 }));
    const held = await query<{ status: string; attempts: number; at: string }>(
      "SELECT j.status, j.attempts, (extract(epoch FROM j.run_after) * 1000)::bigint::text AS at FROM vm.job j JOIN vm.row r ON r.tbl = 'messages' AND r.id = j.payload->>'messageId' WHERE j.kind = 'message.send' AND r.data->>'campaignId' = $1",
      [night.campaignId]
    );
    assert.equal(held.length, 2);
    for (const job of held) {
      assert.equal(job.status, "queued");
      assert.equal(job.attempts, 0, "waiting is not a failed try");
      assert.ok(Math.abs(Number(job.at) - (day + 31 * 3_600_000)) < 1000, `held until 7 am, got ${new Date(Number(job.at)).toISOString()}`);
    }
    assert.ok((await messages(night.campaignId)).every((m) => m.status === "QUEUED"));

    const tenAm = day + 34 * 3_600_000;
    const later = await at(NOON, () => campaign({ name: "Tomorrow", sendAt: tenAm }));
    assert.equal(later.result.ok, true, later.result.error);
    const [waiting] = await query<{ at: string }>(
      "SELECT (extract(epoch FROM j.run_after) * 1000)::bigint::text AS at FROM vm.job j JOIN vm.row r ON r.tbl = 'messages' AND r.id = j.payload->>'messageId' WHERE r.data->>'campaignId' = $1 LIMIT 1",
      [later.campaignId]
    );
    assert.equal(Number(waiting.at), tenAm);
    const [stopped] = await push(owner, [{ id: mid(), name: "campaign.cancel", args: { shopId: "s_sai", campaignId: later.campaignId }, at: Date.now() }]);
    assert.equal(stopped.ok, true, stopped.error);
    assert.ok((await messages(later.campaignId)).every((m) => m.status === "CANCELLED"));

    const staff: Grant = { accountId: "a_staff_wa", role: "staff", shopId: "s_sai", phone: "9000000199", device: "staff-wa" };
    const refused = await at(NOON, () => campaign({}, staff));
    assert.equal(refused.result.ok, false);
    assert.match(String(refused.result.error), /owner/);

    // Until the site's WhatsApp is connected, a campaign waits instead of piling up as "send by hand".
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    delete process.env.WHATSAPP_ACCESS_TOKEN;
    try {
      const offline = await at(NOON, () => campaign({}));
      assert.equal(offline.result.ok, false);
      assert.match(String(offline.result.error), /WhatsApp number is connected/);
    } finally {
      process.env.WHATSAPP_ACCESS_TOKEN = token;
    }
  });
});
