import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { failWords, templateSends, templateWaits, templateWords } from "@/features/whatsapp-setup";
import { graphError, WhatsAppRefused } from "./graph";
import { sendWhatsAppTemplate } from "./senders";
import { indianPhone, readWebhook, replyId, sameToken, signedByMeta, templateKind, templateValues } from "./whatsapp";
import { news } from "./whatsapp-setup";
import { WA_TEMPLATES } from "./whatsapp-templates";

test("offers and reminders go in the offer template, everything else in the update template", () => {
  assert.equal(templateKind("offer"), "offer");
  assert.equal(templateKind("reminder"), "offer");
  assert.equal(templateKind("update"), "update");
});

test("template values carry the shop's name apart, with no new lines Meta would refuse", () => {
  assert.deepEqual(templateValues("Sri Sai Tiffins", "Sri Sai Tiffins: Your order #12 is ready"), { shop: "Sri Sai Tiffins", body: "Your order #12 is ready" });
  assert.deepEqual(templateValues("Glow", "Glow: 10% off\n\ntoday     only\t"), { shop: "Glow", body: "10% off today   only" });
  assert.equal(templateValues("", "Hello").shop, "A shop");
});

test("only Meta's signature on the exact body passes", () => {
  const body = '{"object":"whatsapp_business_account"}';
  const sign = (secret: string, raw = body) => `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  assert.equal(signedByMeta(body, sign("app-secret"), "app-secret"), true);
  assert.equal(signedByMeta(body, sign("other"), "app-secret"), false);
  assert.equal(signedByMeta(`${body} `, sign("app-secret"), "app-secret"), false);
  assert.equal(signedByMeta(body, null, "app-secret"), false);
  assert.equal(signedByMeta(body, "sha256=zz", "app-secret"), false);
  assert.equal(signedByMeta(body, sign(""), ""), false, "no secret set means nothing passes");
  assert.equal(sameToken("abc", "abc"), true);
  assert.equal(sameToken("abc", "abd"), false);
  assert.equal(sameToken("", ""), false);
});

test("a webhook gives receipts and replies, only for our number and Indian mobiles, and nothing else", () => {
  const value = (phoneNumberId: string, more: Record<string, unknown>) => ({ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: phoneNumberId }, ...more } });
  const payload = {
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          value("111", {
            contacts: [{ profile: { name: "Ramesh" }, wa_id: "919000001001" }],
            statuses: [
              { id: "wamid.A", status: "delivered", timestamp: "1766034000", recipient_id: "919000001001" },
              { id: "wamid.B", status: "failed", timestamp: "1766034000", recipient_id: "919000001001", errors: [{ code: 131050 }] },
              { id: "wamid.C", status: "deleted", recipient_id: "919000001001" },
              { id: "wamid.D", status: "read", recipient_user_id: "IN.13491208655302741918" }
            ],
            messages: [
              { id: "wamid.in1", from: "919000001001", timestamp: "1766034060", type: "text", text: { body: "STOP" }, context: { id: "wamid.A" } },
              { id: "wamid.in2", from: "919000001001", timestamp: "1766034070", type: "button", button: { text: "Stop offers", payload: "stop" } },
              { id: "wamid.in3", from: "919000001001", timestamp: "1766034080", type: "image", image: { caption: "This one" } },
              { id: "wamid.in4", from: "919000001001", timestamp: "1766034090", type: "sticker", sticker: {} },
              // Someone with a username, whose number WhatsApp hides.
              { id: "wamid.in5", from_user_id: "IN.13491208655302741918", timestamp: "1766034095", type: "text", text: { body: "Is it ready" }, context: { id: "wamid.D" } },
              // Not from a customer of ours, not their words, and not for a shop.
              { id: "wamid.in6", from: "14155550100", type: "text", text: { body: "Hi" } },
              { id: "wamid.in7", from: "919000001001", type: "system", system: { body: "changed their number", type: "user_changed_number" } },
              { id: "wamid.in8", from: "919000001001", type: "button", button: { text: "I didn't request a code", payload: "DID_NOT_REQUEST_CODE" } }
            ]
          }),
          { ...value("111", { user_preferences: [{ wa_id: "919000001002", category: "marketing_messages", value: "stop" }, { wa_id: "919000001003", category: "marketing_messages", value: "resume" }] }), field: "user_preferences" },
          value("222", { statuses: [{ id: "wamid.X", status: "read", recipient_id: "919000001001" }] })
        ]
      }
    ]
  };
  const ours = { phoneId: "111", wabaId: "777" };
  const events = readWebhook(payload, ours);
  assert.deepEqual(events.statuses, [
    { wamid: "wamid.A", status: "delivered", at: 1766034000000 },
    { wamid: "wamid.B", status: "failed", at: 1766034000000, code: 131050 },
    { wamid: "wamid.D", status: "read", at: events.statuses[2].at }
  ]);
  assert.deepEqual(
    events.inbound.map((m) => [m.wamid, m.text, m.replyTo]),
    [
      ["wamid.in1", "STOP", "wamid.A"],
      ["wamid.in2", "Stop offers", null],
      ["wamid.in3", "This one", null],
      ["wamid.in4", "(sticker)", null],
      ["wamid.in5", "Is it ready", "wamid.D"]
    ]
  );
  assert.deepEqual([events.inbound[0].phone, events.inbound[4].phone], ["9000001001", null]);
  assert.deepEqual([events.stops, events.account], [["9000001002"], false]);
  assert.ok(!JSON.stringify(events).includes("Ramesh"), "the WhatsApp profile name is not kept");
  const nothing = { statuses: [], inbound: [], stops: [], account: false };
  assert.deepEqual(readWebhook({ object: "page", entry: [] }, ours), nothing);
  // News about our account is only a nudge to ask Meta; another account's is nothing.
  const about = (id: string) => ({ object: "whatsapp_business_account", entry: [{ id, changes: [{ field: "message_template_status_update", value: { event: "APPROVED" } }] }] });
  assert.deepEqual(readWebhook(about("777"), ours), { ...nothing, account: true });
  assert.deepEqual(readWebhook(about("888"), ours), nothing);
  assert.equal(indianPhone("919876543210"), "9876543210");
  assert.equal(indianPhone("14155550100"), null);
});

test("refusals that won't pass on a retry are told apart from limits worth waiting for", () => {
  const refused = (status: number, code: number) => graphError(status, JSON.stringify({ error: { code, message: "x" } })) instanceof WhatsAppRefused;
  assert.equal(refused(400, 131026), true, "number not on WhatsApp");
  assert.equal(refused(400, 132001), true, "template not approved yet");
  assert.equal(refused(400, 130429), false, "rate limit: try again");
  assert.equal(refused(400, 131056), false, "too many to one number: try again");
  assert.equal(refused(400, 131057), false, "in maintenance: try again");
  assert.equal(refused(500, 131026), false, "Meta down: try again");
  assert.deepEqual([graphError(400, "not json") instanceof WhatsAppRefused, graphError(400, "not json").code], [false, 0]);
  assert.equal(graphError(401, JSON.stringify({ error: { code: 190, message: "expired" } })).code, 190);
  assert.match(replyId("wamid.in1"), /^m_wa_[0-9a-f]{24}$/);
  assert.equal(replyId("wamid.in1"), replyId("wamid.in1"));
});

test("the templates keep to Meta's rules, and each answer about them reads plainly", () => {
  for (const { body, sends } of [WA_TEMPLATES.update, WA_TEMPLATES.offer]) {
    const [part] = sends.components as { text: string; example: { body_text: string[][] } }[];
    assert.equal(part.text, body);
    assert.ok(!/^\{\{|\}\}$/.test(body), "no value at the start or the end");
    assert.deepEqual(body.match(/\{\{\d\}\}/g), ["{{1}}", "{{2}}"]);
    assert.equal(part.example.body_text[0].length, 2);
    assert.ok(part.example.body_text[0].every((sample) => !/[#$%]/.test(sample)));
  }
  const state = (status: string, reason: string | null = null) => ({ status, category: null, reason });
  assert.deepEqual(["APPROVED", "FLAGGED", "PENDING", "PAUSED"].map((s) => templateSends(state(s))), [true, true, false, false]);
  assert.deepEqual([templateSends(undefined), templateWaits(state("PENDING")), templateWaits(undefined)], [false, true, false]);
  assert.equal(templateWords(undefined).text, "Not sent to Meta yet");
  assert.match(templateWords(undefined, true).text, /^Refused by Meta for now, sent again by itself/);
  assert.equal(templateWords(state("REJECTED", "PROMOTIONAL")).text, "Rejected, Meta reads it as an offer");
  assert.equal(templateWords(state("SOMETHING_NEW")).tone, "bad");
  assert.match(failWords(131026), /isn't on WhatsApp/);
  assert.match(failWords(999), /error 999/);
});

test("Admins hear only what changed", () => {
  const now = { checkedAt: 1_000, tokenEnds: null, numbers: [], number: { number: "+91 90000 00001", name: "", on: true, quality: null }, needsPin: false, webhook: true, templates: { update: { status: "PENDING", category: "UTILITY", reason: null } }, sending: "AVAILABLE", limit: 250, problems: {} };
  assert.deepEqual(news(null, now), []);
  assert.deepEqual(news(now, { ...now, checkedAt: 2_000 }), []);
  const approved = { ...now, templates: { update: { status: "APPROVED", category: "UTILITY", reason: null } } };
  assert.equal(news(now, approved).length, 1);
  assert.match(news(approved, { ...approved, templates: {} })[0], /no longer in the account/);
  assert.match(news(now, { ...now, number: { ...now.number, on: false } })[0], /no longer registered/);
  const ends = { ...now, tokenEnds: now.checkedAt + 20 * 86_400_000 };
  assert.deepEqual(news(now, ends), []);
  const near = { ...ends, checkedAt: ends.checkedAt + 11 * 86_400_000 };
  assert.match(news(ends, near)[0], /within 10 days/);
  assert.deepEqual(news(near, { ...near, checkedAt: near.checkedAt + 86_400_000 }), [], "told once");
});

test("a template message goes with the shop's name and text as its two values", async () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = { driver: env.VM_MSG_DRIVER, id: env.WHATSAPP_PHONE_NUMBER_ID, token: env.WHATSAPP_ACCESS_TOKEN };
  const realFetch = globalThis.fetch;
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  let answer: Response = new Response(JSON.stringify({ messages: [{ id: "wamid.out1" }] }), { status: 200 });
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return answer;
  }) as typeof fetch;
  Object.assign(env, { VM_MSG_DRIVER: "whatsapp", WHATSAPP_PHONE_NUMBER_ID: "111", WHATSAPP_ACCESS_TOKEN: "token" });
  try {
    const result = await sendWhatsAppTemplate("9000001001", "offer", "Sri Sai Tiffins", "Sri Sai Tiffins: 10% off idli before 10 am");
    assert.deepEqual(result, { id: "wamid.out1", sent: true });
    assert.match(sent[0].url, /\/111\/messages$/);
    assert.deepEqual(sent[0].body, {
      messaging_product: "whatsapp",
      to: "919000001001",
      type: "template",
      template: { name: "vyapaarmate_offer", language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: "Sri Sai Tiffins" }, { type: "text", text: "10% off idli before 10 am" }] }] }
    });
    answer = new Response(JSON.stringify({ error: { code: 131026, message: "Message undeliverable" } }), { status: 400 });
    await assert.rejects(sendWhatsAppTemplate("9000001001", "update", "Sri Sai Tiffins", "Ready"), WhatsAppRefused);
    answer = new Response(JSON.stringify({ error: { code: 130429, message: "Rate limit hit" } }), { status: 400 });
    await assert.rejects(sendWhatsAppTemplate("9000001001", "update", "Sri Sai Tiffins", "Ready"), (error: Error) => !(error instanceof WhatsAppRefused) && /answered 400/.test(error.message));
  } finally {
    globalThis.fetch = realFetch;
    // process.env turns undefined into "undefined", so a value that wasn't there is deleted.
    for (const [key, value] of [["VM_MSG_DRIVER", saved.driver], ["WHATSAPP_PHONE_NUMBER_ID", saved.id], ["WHATSAPP_ACCESS_TOKEN", saved.token]] as const) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  }
});
