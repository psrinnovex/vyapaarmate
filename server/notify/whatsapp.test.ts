import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { sendWhatsAppTemplate } from "./senders";
import { indianPhone, readWebhook, refusal, replyId, sameToken, signedByMeta, templateKind, templateValues, WhatsAppRefused } from "./whatsapp";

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
              { id: "wamid.D", status: "read", recipient_id: "14155550100" }
            ],
            messages: [
              { id: "wamid.in1", from: "919000001001", timestamp: "1766034060", type: "text", text: { body: "STOP" }, context: { id: "wamid.A" } },
              { id: "wamid.in2", from: "919000001001", timestamp: "1766034070", type: "button", button: { text: "Stop offers", payload: "stop" } },
              { id: "wamid.in3", from: "919000001001", timestamp: "1766034080", type: "image", image: { caption: "This one" } },
              { id: "wamid.in4", from: "919000001001", timestamp: "1766034090", type: "sticker", sticker: {} }
            ]
          }),
          value("222", { statuses: [{ id: "wamid.X", status: "read", recipient_id: "919000001001" }] })
        ]
      }
    ]
  };
  const events = readWebhook(payload, "111");
  assert.deepEqual(events.statuses, [
    { wamid: "wamid.A", status: "delivered", phone: "9000001001", at: 1766034000000 },
    { wamid: "wamid.B", status: "failed", phone: "9000001001", at: 1766034000000, code: 131050 }
  ]);
  assert.deepEqual(
    events.inbound.map((m) => [m.wamid, m.text, m.replyTo]),
    [
      ["wamid.in1", "STOP", "wamid.A"],
      ["wamid.in2", "Stop offers", null],
      ["wamid.in3", "This one", null],
      ["wamid.in4", "(sticker)", null]
    ]
  );
  assert.ok(!JSON.stringify(events).includes("Ramesh"), "the WhatsApp profile name is not kept");
  assert.deepEqual(readWebhook({ object: "page", entry: [] }, "111"), { statuses: [], inbound: [] });
  assert.equal(indianPhone("919876543210"), "9876543210");
  assert.equal(indianPhone("14155550100"), null);
});

test("refusals that won't pass on a retry are told apart from limits worth waiting for", () => {
  const body = (code: number) => JSON.stringify({ error: { code, message: "x" } });
  assert.ok(refusal(400, body(131026)) instanceof WhatsAppRefused, "number not on WhatsApp");
  assert.equal(refusal(400, body(132001))?.code, 132001, "template not approved yet");
  assert.equal(refusal(400, body(130429)), null, "rate limit: try again");
  assert.equal(refusal(400, body(131056)), null, "too many to one number: try again");
  assert.equal(refusal(500, body(131026)), null, "Meta down: try again");
  assert.equal(refusal(400, "not json"), null);
  assert.match(replyId("wamid.in1"), /^m_wa_[0-9a-f]{24}$/);
  assert.equal(replyId("wamid.in1"), replyId("wamid.in1"));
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
