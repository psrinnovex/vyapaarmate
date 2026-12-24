/**
 * Connecting WhatsApp from Settings, against a local Postgres and a stand-in for Meta. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/admin/whatsapp.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";
import { GET as webhookGet, POST as webhookPost } from "@/app/api/v2/webhooks/whatsapp/route";
import { setPlatform } from "@/features/platform";
import { requestCode } from "../auth/flows";
import { newTotpSecret, totpAt } from "../auth/totp";
import { pool, query } from "../db";
import { FakeMeta } from "../dev/fake-meta";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { HttpError } from "../http";
import { runJobs } from "../jobs/run";
import { codeRoutes, sendCode, sendWhatsApp, sendWhatsAppTemplate, whatsAppLive } from "../notify/senders";
import { savedWhatsApp } from "../notify/whatsapp-settings";
import { loadPlatform } from "../platform";
import { resealOld } from "../reseal";
import type { Grant } from "../sync/visibility";
import { consoleSettings } from "./settings";
import { templatesInUse } from "./templates";
import { checkWhatsApp, chooseNumber, codesOnWhatsApp, connectWhatsApp, numberPin, removeWhatsApp, testWhatsApp } from "./whatsapp";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const env = process.env as Record<string, string | undefined>;

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya", job: null };
const manager: Grant = { ...admin, job: "Support lead" };
const says = (status: number, words: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && words.test(e.message);
const jobs = (kind: string) => query<{ payload: Record<string, string>; status: string }>("SELECT payload, status FROM vm.job WHERE kind = $1 ORDER BY id", [kind]);

describe("WhatsApp connected from Settings", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  const secret = newTotpSecret();
  const code = () => totpAt(secret, Date.now());
  const realFetch = globalThis.fetch;
  let meta: FakeMeta;
  const keys = (more: Record<string, string> = {}) => ({ appId: meta.app.id, wabaId: meta.account.id, secret: meta.app.secret, token: meta.token.value, code: code(), ...more });
  const card = async () => (await consoleSettings(admin)).edit.whatsapp!;
  const approve = (...names: string[]) => names.forEach((name) => (meta.template(name)!.status = "APPROVED"));
  /** Meta calls our webhook, signed with the app secret. */
  const call = async (field: string, value: Record<string, unknown>, more: { account?: string; secret?: string } = {}) => {
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: more.account ?? meta.account.id, changes: [{ field, value: { metadata: { phone_number_id: "1111" }, ...value } }] }] });
    const signature = `sha256=${createHmac("sha256", more.secret ?? meta.app.secret).update(raw).digest("hex")}`;
    return webhookPost(new Request("http://localhost/api/v2/webhooks/whatsapp", { method: "POST", body: raw, headers: { "x-hub-signature-256": signature } }));
  };
  const work = () => runJobs({ deadlineMs: 10_000 });

  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    await query("UPDATE vm.account SET totp_secret = $1 WHERE id = 'a_admin'", [secret]);
    env.VM_EMAIL_DRIVER = "log";
    env.VM_PUSH_DRIVER = "log";
    globalThis.fetch = (async (input: string, init?: RequestInit) => meta.fetch(String(input), init)) as typeof fetch;
  });
  beforeEach(async () => {
    meta = new FakeMeta((address) => webhookGet(new Request(address)));
    await query("DELETE FROM vm.platform_setting");
    await query("DELETE FROM vm.job");
    await query("DELETE FROM vm.webhook");
    await query("DELETE FROM vm.attempt");
    await loadPlatform({ fresh: true });
  });
  after(async () => {
    globalThis.fetch = realFetch;
    setPlatform(null);
    await query("DELETE FROM vm.platform_setting");
    await loadPlatform({ fresh: true });
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("only an Admin connects it, and keys Meta doesn't accept are explained and not kept", async () => {
    await assert.rejects(connectWhatsApp(manager, keys()), says(403, /Admin/));
    await assert.rejects(connectWhatsApp(admin, keys({ code: "000000" })), says(400, /code is not right/));
    assert.equal(meta.calls.length, 0, "nothing is asked before the code is right");
    await assert.rejects(connectWhatsApp(admin, keys({ appId: "my app" })), says(400, /App ID is a number/));
    await assert.rejects(connectWhatsApp(admin, keys({ secret: "f".repeat(32) })), says(400, /doesn't accept this App ID with this App secret/));
    await assert.rejects(connectWhatsApp(admin, keys({ token: `EAA${"c".repeat(120)}` })), says(400, /expired or wasn't copied whole/));
    meta.token.appId = "555";
    await assert.rejects(connectWhatsApp(admin, keys()), says(400, /made for another app, Another app/));
    meta.token.appId = meta.app.id;
    meta.token.scopes = ["whatsapp_business_management"];
    await assert.rejects(connectWhatsApp(admin, keys()), says(400, /may not send messages.*whatsapp_business_messaging ticked/));
    meta.token.scopes.push("whatsapp_business_messaging");
    await assert.rejects(connectWhatsApp(admin, keys({ wabaId: "111222333" })), says(400, /can't open this WhatsApp Business Account/));
    meta.down = /debug_token/;
    await assert.rejects(connectWhatsApp(admin, keys()), says(503, /Meta didn't answer/));
    assert.equal((await consoleSettings(admin)).edit.whatsapp, null);
    assert.ok(!meta.calls.some((c) => c.startsWith("POST")), "nothing was changed at Meta");
  });

  test("connecting registers the number, points the webhook here and submits the templates, and no key is shown", async () => {
    await connectWhatsApp(admin, keys({ token: ` ${meta.token.value.slice(0, 60)}\n${meta.token.value.slice(60)} ` }));
    const { status, phoneId } = await card();
    assert.equal(phoneId, "1111");
    assert.deepEqual(status!.number, { number: "+91 90000 00001", name: "VyapaarMate", on: true, quality: "UNKNOWN" });
    assert.match(meta.numbers[0].pin!, /^\d{6}$/);
    assert.deepEqual([status!.webhook, meta.subscribed, status!.limit, status!.tokenEnds], [true, true, 250, null]);
    assert.match(meta.webhook!.callback_url, /\/api\/v2\/webhooks\/whatsapp$/);
    assert.deepEqual(status!.problems, {});
    assert.deepEqual(Object.values(status!.templates).map((t) => t!.status), ["PENDING", "PENDING", "PENDING"]);
    assert.deepEqual(meta.templates.map((t) => [t.name, t.category]).sort(), [["vyapaarmate_code", "AUTHENTICATION"], ["vyapaarmate_offer", "MARKETING"], ["vyapaarmate_update", "UTILITY"]]);
    assert.equal(meta.template("vyapaarmate_code")!.sent.message_send_ttl_seconds, 600);

    // Sealed in the database; nowhere on a screen, in the audit log or in an email.
    const [row] = await query<{ value: Record<string, string> }>("SELECT value FROM vm.platform_setting WHERE key = 'whatsapp'");
    const secrets = [meta.app.secret, meta.token.value, meta.numbers[0].pin!, meta.webhook!.verify_token];
    const seen = [JSON.stringify(row.value), JSON.stringify(await consoleSettings(admin)), JSON.stringify(await query("SELECT did FROM vm.audit")), JSON.stringify(await jobs("admin.alert"))];
    for (const text of seen) for (const value of secrets) assert.ok(!text.includes(value));
    for (const field of ["secret", "token", "verify", "pin"]) assert.match(row.value[field], /^v1\./);
    assert.match((await jobs("admin.alert"))[0].payload.title, /connected/);
    // The ids and the by-hand token are for those who may change them.
    assert.equal((await consoleSettings({ ...admin, job: "Growth manager" })).edit.whatsapp!.ids, null);

    // Running it again changes nothing at Meta.
    const before = meta.calls.length;
    await checkWhatsApp(admin);
    assert.ok(!meta.calls.slice(before).some((c) => c.startsWith("POST")));
  });

  test("nothing goes until Meta approves a template; then it starts by itself and the Admins are told once", async () => {
    await connectWhatsApp(admin, keys());
    await query("DELETE FROM vm.job WHERE kind = 'admin.alert'");
    assert.deepEqual(await sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready"), { id: null, sent: false });
    assert.equal(whatsAppLive(), false);
    // An answer inside a customer's 24 hours needs no template.
    assert.equal((await sendWhatsApp("9812345670", "Hello")).sent, true);

    approve("vyapaarmate_update", "vyapaarmate_offer", "vyapaarmate_code");
    const notice = (name: string) => call("message_template_status_update", { event: "APPROVED", message_template_name: name, message_template_language: "en" });
    assert.equal((await Promise.all(["vyapaarmate_update", "vyapaarmate_offer", "vyapaarmate_code"].map(notice))).every((r) => r.status === 200), true);
    await work();
    const news = await jobs("admin.alert");
    assert.equal(news.length, 1, JSON.stringify(news));
    assert.match(news[0].payload.body, /Order updates: Meta approved.*Offers: Meta approved.*Sign-in codes: Meta approved/);

    assert.equal((await sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready")).sent, true);
    assert.equal(whatsAppLive(), true);
    assert.equal(codeRoutes().phone, true);
    await sendCode("9812345670", "482913");
    const last = meta.sent.at(-1)!.body.template as { name: string; language: { code: string } };
    assert.deepEqual([last.name, last.language.code, meta.sent.at(-1)!.to], ["vyapaarmate_code", "en", "919812345670"]);
    const board = await templatesInUse(admin);
    assert.deepEqual(board.templates.map((t) => t.status.text), ["Sending", "Sending", "Sending codes"]);

    // A number WhatsApp can't reach is told so, and pointed to email.
    const ask = (phone: string) => requestCode(new Request("http://localhost/api/v2/auth/code", { method: "POST", body: JSON.stringify({ phone, purpose: "customer" }), headers: { "Content-Type": "application/json" } }));
    meta.refuseNext = 131026;
    await assert.rejects(ask("9812345699"), says(400, /can't deliver a code to this number.*use your email/));
    assert.equal((await ask("9812345698")).status, 200);

    // An Admin can keep codes to email only.
    await assert.rejects(codesOnWhatsApp(manager, false), says(403, /Admin/));
    await codesOnWhatsApp(admin, false);
    assert.equal((await templatesInUse(admin)).templates[2].status.text, "Approved, codes go by email");
  });

  test("a sign-in code template Meta refuses is sent again by itself each time the limit rises, and the Admins hear the answer once", async () => {
    const posts = () => meta.calls.filter((c) => c === `POST ${meta.account.id}/message_templates`).length;
    const look = async () => {
      await query("DELETE FROM vm.job");
      await call("phone_number_quality_update", { event: "UPGRADE" });
      await work();
      return (await jobs("admin.alert")).map((j) => j.payload.body);
    };
    meta.takesCodes = false;
    await connectWhatsApp(admin, keys());
    let { status } = await card();
    assert.match(status!.problems.templates!, /Sign-in codes: Meta says: This WhatsApp Business account does not have permission/);
    assert.deepEqual([status!.templates.code, status!.codeRefused], [undefined, 250]);
    assert.match((await templatesInUse(admin)).templates[2].status.text, /^Refused by Meta for now, sent again by itself/);

    // At the same limit the answer would be the same, so it isn't asked.
    const asked = posts();
    assert.deepEqual([await look(), posts()], [[], asked]);

    // A higher limit: asked once, and told once.
    meta.limit = "TIER_2K";
    const told = await look();
    assert.equal(told.length, 1);
    assert.match(told[0], /^Sign-in codes: Meta refused the template again, at a limit of 2,000 people a day/);
    assert.deepEqual([await look(), posts(), (await card()).status!.codeRefused], [[], asked + 1, 2000]);

    // Meta not answering isn't an answer: the next look asks again. Codes switched off: nothing is asked.
    meta.limit = "TIER_10K";
    meta.takesCodes = true;
    meta.down = /^POST .*message_templates/;
    assert.deepEqual([await look(), (await card()).status!.codeRefused], [[], 2000]);
    meta.down = null;
    await codesOnWhatsApp(admin, false);
    assert.deepEqual([await look(), meta.template("vyapaarmate_code")], [[], undefined]);
    assert.equal((await templatesInUse(admin)).templates[2].status.text, "Not sent to Meta yet");
    await codesOnWhatsApp(admin, true);
    const taken = await look();
    assert.equal(taken.length, 1);
    assert.match(taken[0], /^Sign-in codes: Meta took the template this time and is looking at it/);
    ({ status } = await card());
    assert.deepEqual([status!.templates.code!.status, status!.codeRefused], ["PENDING", undefined]);
    assert.deepEqual(await look(), []);
  });

  test("a rejected or paused template stops only its own messages; Meta being slow stops none", async () => {
    await connectWhatsApp(admin, keys());
    approve("vyapaarmate_update", "vyapaarmate_offer");
    Object.assign(meta.template("vyapaarmate_code")!, { status: "REJECTED", rejected_reason: "INVALID_FORMAT" });
    await checkWhatsApp(admin);
    assert.match((await templatesInUse(admin)).templates[2].status.text, /^Rejected, Meta didn't accept its format/);

    meta.down = /message_templates|phone_numbers|subscriptions/;
    await checkWhatsApp(admin);
    const { status } = await card();
    assert.match(status!.problems.templates!, /Meta didn't answer/);
    assert.equal((await sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready")).sent, true, "what was approved still goes");
    assert.equal(status!.webhook, true);
    meta.down = null;

    meta.template("vyapaarmate_offer")!.status = "PAUSED";
    await query("DELETE FROM vm.job");
    await call("message_template_status_update", { event: "PAUSED", message_template_name: "vyapaarmate_offer" });
    await work();
    assert.match((await jobs("admin.alert"))[0].payload.body, /^Offers: the template can't be used \(paused\)/);
    assert.equal(whatsAppLive(), false);
    assert.equal((await sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready")).sent, true);
  });

  test("a number with its own PIN, several numbers and one not verified each ask for what they need", async () => {
    meta.numbers[0].pin = "135790";
    await connectWhatsApp(admin, keys());
    let { status } = await card();
    assert.equal(status!.needsPin, true);
    assert.match(status!.problems.number!, /two-step PIN of its own/);
    assert.equal(status!.webhook, true, "the other steps still ran");
    await assert.rejects(numberPin(admin, "12"), says(400, /6 digits/));
    await numberPin(admin, "111111");
    assert.equal((await card()).status!.needsPin, true);
    await numberPin(admin, "135790");
    ({ status } = await card());
    assert.deepEqual([status!.needsPin, status!.number!.on, status!.problems.number], [false, true, undefined]);

    // Meta's test number is never offered; with two of our own, an Admin chooses.
    meta.addNumber("0000", "+1 555 010 0000", "Test Number", { status: "CONNECTED" });
    const second = meta.addNumber("2222", "+91 90000 00002", "VyapaarMate Offers", { code_verification_status: "NOT_VERIFIED" });
    await query("DELETE FROM vm.platform_setting");
    await connectWhatsApp(admin, keys());
    ({ status } = await card());
    assert.deepEqual(status!.numbers.map((n) => n.id), ["1111", "2222"]);
    assert.equal(status!.number, null);
    assert.match(status!.problems.number!, /^Choose the number/);
    await assert.rejects(chooseNumber(admin, "0000"), says(400, /not in the account/));
    await chooseNumber(admin, "2222");
    assert.match((await card()).status!.problems.number!, /hasn't verified this number/);
    second.code_verification_status = "VERIFIED";
    await checkWhatsApp(admin);
    assert.equal((await card()).status!.number!.on, true);
    // Only our number's messages are ours.
    assert.deepEqual(await (await call("messages", { statuses: [{ id: "wamid.x", status: "read" }] })).json(), { ok: true, events: 0 });
  });

  test("when the app doesn't take the webhook from us, the two values to paste are shown until it works", async () => {
    meta.takesWebhook = false;
    await connectWhatsApp(admin, keys());
    const { status, byHand } = await card();
    assert.equal(status!.webhook, false);
    assert.match(status!.problems.webhook!, /don't reach VyapaarMate yet.*error 100/);
    assert.match(byHand!.url, /\/api\/v2\/webhooks\/whatsapp$/);
    const verify = (token: string) => webhookGet(new Request(`${byHand!.url}?hub.mode=subscribe&hub.challenge=77&hub.verify_token=${token}`));
    assert.equal((await verify("wrong")).status, 403);
    assert.equal(await (await verify(byHand!.verify)).text(), "77");
    meta.webhook = { callback_url: byHand!.url, verify_token: byHand!.verify, fields: "messages" };
    await checkWhatsApp(admin);
    const now = await card();
    assert.deepEqual([now.status!.webhook, now.byHand, now.status!.problems], [true, null, {}]);
  });

  test("a test message shows how far it got, and a refusal says why", async () => {
    await connectWhatsApp(admin, keys());
    await assert.rejects(testWhatsApp(admin, "98123 45670"), says(400, /hasn't approved/));
    approve("vyapaarmate_update");
    await checkWhatsApp(admin);
    await assert.rejects(testWhatsApp(admin, "12345"), says(400, /10-digit/));
    meta.refuseNext = 131026;
    await assert.rejects(testWhatsApp(admin, "9812345670"), says(400, /isn't on WhatsApp/));
    await testWhatsApp(admin, "98123 45670");
    const receipt = (status: string, more = {}) => call("messages", { statuses: [{ id: meta.sent.at(-1)!.id, status, timestamp: "1766120000", ...more }] });
    await receipt("delivered");
    await work();
    assert.deepEqual([(await card()).status!.test!.status, (await card()).status!.test!.to], ["delivered", "5670"]);
    await receipt("read");
    await work();
    await receipt("sent");
    await work();
    await checkWhatsApp(admin);
    assert.equal((await card()).status!.test!.status, "read", "a late receipt and a new check don't undo it");
    await testWhatsApp(admin, "9812345670");
    await receipt("failed", { errors: [{ code: 131042 }] });
    await work();
    assert.deepEqual([(await card()).status!.test!.status, (await card()).status!.test!.code], ["failed", 131042]);
  });

  test("a token that stops working is told at once, and a new one carries on with the same number", async () => {
    await connectWhatsApp(admin, keys());
    approve("vyapaarmate_update");
    await checkWhatsApp(admin);
    const pin = savedWhatsApp()!.pin;
    await query("DELETE FROM vm.job");
    meta.token.valid = false;
    await assert.rejects(sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready"));
    await work();
    assert.match((await jobs("admin.alert"))[0].payload.body, /access token no longer works/);
    assert.match((await card()).status!.problems.keys!, /access token no longer works/);
    assert.deepEqual(await sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready"), { id: null, sent: false });

    meta.token = { ...meta.token, value: `EAA${"d".repeat(120)}`, valid: true, expiresAt: Math.floor(Date.now() / 1000) + 5 * 86_400 };
    await connectWhatsApp(admin, keys());
    const now = await card();
    assert.deepEqual([now.phoneId, now.status!.number!.on, now.status!.problems.keys, savedWhatsApp()!.pin], ["1111", true, undefined, pin]);
    assert.equal((await sendWhatsAppTemplate("9812345670", "update", "Sri Sai Tiffins", "Ready")).sent, true);
  });

  test("Meta stopping the account, and a token about to end, reach the Admins once each", async () => {
    await connectWhatsApp(admin, keys());
    approve("vyapaarmate_update", "vyapaarmate_offer", "vyapaarmate_code");
    await checkWhatsApp(admin);
    await query("DELETE FROM vm.job");
    meta.health = { can_send_message: "BLOCKED", entities: [{ entity_type: "WABA", can_send_message: "BLOCKED", errors: [{ error_code: 141006, error_description: "There is an error with the payment method." }] }] };
    meta.token.expiresAt = Math.floor(Date.now() / 1000) + 5 * 86_400;
    await call("account_update", { event: "ACCOUNT_RESTRICTION" });
    await work();
    await call("account_update", { event: "ACCOUNT_RESTRICTION" });
    await work();
    const news = await jobs("admin.alert");
    assert.equal(news.length, 1);
    assert.match(news[0].payload.body, /stopped messages from going.*payment method.*token ends within 10 days/);
    assert.equal(whatsAppLive(), false);
    assert.equal((await query("SELECT 1 FROM vm.job WHERE kind = 'whatsapp.check' AND status = 'queued'")).length, 1, "asked again in half an hour");
    // Another account's news, or one not signed with our secret, does nothing.
    await query("DELETE FROM vm.job");
    await call("account_update", {}, { account: "444" });
    assert.equal((await call("account_update", {}, { secret: "0".repeat(32) })).status, 401);
    assert.equal((await jobs("whatsapp.check")).length, 0);
  });

  test("the keys are sealed again with a new secrets key, and disconnecting removes everything here", async () => {
    await connectWhatsApp(admin, keys());
    const opened = savedWhatsApp()!;
    env.VM_SECRETS_KEY = "n".repeat(40);
    env.VM_SECRETS_KEY_PREVIOUS = "vyapaarmate-local-development-only-secrets";
    try {
      assert.ok((await resealOld()) >= 4);
      delete env.VM_SECRETS_KEY_PREVIOUS;
      await loadPlatform({ fresh: true });
      const now = savedWhatsApp()!;
      assert.deepEqual([now.secret, now.token, now.verify, now.pin], [opened.secret, opened.token, opened.verify, opened.pin]);
      await assert.rejects(removeWhatsApp(admin, "000000"), says(400, /code is not right/));
      await query("UPDATE vm.account SET totp_secret = $1 WHERE id = 'a_admin'", [secret]);
      await removeWhatsApp(admin, code());
    } finally {
      delete env.VM_SECRETS_KEY;
      delete env.VM_SECRETS_KEY_PREVIOUS;
    }
    assert.equal(meta.subscribed, false);
    assert.equal((await query("SELECT 1 FROM vm.platform_setting WHERE key LIKE 'whatsapp%'")).length, 0);
    assert.equal(savedWhatsApp(), null);
    await assert.rejects(checkWhatsApp(admin), says(400, /not connected/));
  });
});
