/**
 * Signing in with a code sent by email (while phone codes are off), against a local Postgres:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/auth/email-codes.test.ts
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { codeRoutes } from "../notify/senders";
import { confirmCode, requestCode } from "./flows";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
let ip = 0;
const post = (path: string, data: unknown) =>
  new Request(`http://localhost/api/v2/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${++ip}`, "x-vm-device": `device${ip}` },
    body: JSON.stringify(data)
  });
const read = async (response: Response) => (await response.json()) as Record<string, unknown> & { account?: Record<string, unknown> };

async function signIn(email: string, purpose: "customer" | "business" | "join", name?: string) {
  // One code every 30 seconds per address: the test asks again at once.
  await query("DELETE FROM vm.otp WHERE phone = $1", [email.toLowerCase()]);
  const sent = await read(await requestCode(post("code", { email, purpose })));
  assert.match(String(sent.devCode), /^\d{6}$/, "development shows the code");
  return read(await confirmCode(post("code/verify", { otpId: sent.otpId, email, code: sent.devCode, purpose, name, kind: "app" })));
}

test("codes go where a driver is set up: never to a log on a live site", () => {
  const saved = { ...process.env };
  const env = process.env as Record<string, string | undefined>;
  try {
    env.NODE_ENV = "production";
    delete env.VM_OTP_DRIVER;
    delete env.WHATSAPP_PHONE_NUMBER_ID;
    delete env.WHATSAPP_ACCESS_TOKEN;
    env.VM_EMAIL_DRIVER = "resend";
    env.RESEND_API_KEY = "re_test";
    env.VM_EMAIL_FROM = "VyapaarMate <no-reply@example.com>";
    assert.deepEqual(codeRoutes(), { phone: false, email: true });
    env.WHATSAPP_PHONE_NUMBER_ID = "1";
    env.WHATSAPP_ACCESS_TOKEN = "t";
    delete env.VM_EMAIL_DRIVER;
    assert.deepEqual(codeRoutes(), { phone: true, email: false });
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete env[key];
    Object.assign(process.env, saved);
  }
});

describe("signing in with an email code", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("a new customer gets an account with the email and no phone, and signs in again to the same one", async () => {
    const first = await signIn("Asha@Example.com", "customer", "Asha");
    assert.equal(first.account?.email, "asha@example.com");
    assert.equal(first.account?.phone, null);
    assert.equal(first.account?.role, "customer");
    assert.ok(first.token, "the apps get a session token");
    const again = await signIn("asha@example.com", "customer");
    assert.equal(again.account?.id, first.account?.id);
  });

  test("a shop's people sign in to the business by email only when the email is on their account", async () => {
    await assert.rejects(requestCode(post("code", { email: "nobody@example.com", purpose: "business" })), /No business uses this email/);
    await query("UPDATE vm.account SET email = 'sai@example.com' WHERE id = 'a_s_sai'");
    const owner = await signIn("sai@example.com", "business");
    assert.equal(owner.account?.shopId, "s_sai");
    await assert.rejects(signIn("sai@example.com", "join"), /already runs a business/);
  });

  test("registering a shop by email starts a customer account that registering turns into the owner", async () => {
    const joined = await signIn("newshop@example.com", "join", "Lakshmi");
    assert.equal(joined.account?.role, "customer");
    assert.equal(joined.account?.name, "Lakshmi");
  });

  test("a wrong code or an address it wasn't sent to is refused", async () => {
    const sent = await read(await requestCode(post("code", { email: "ravi@example.com", purpose: "customer" })));
    await assert.rejects(confirmCode(post("code/verify", { otpId: sent.otpId, email: "other@example.com", code: sent.devCode, purpose: "customer" })), /expired/);
    await assert.rejects(confirmCode(post("code/verify", { otpId: sent.otpId, email: "ravi@example.com", code: "000000", purpose: "customer" })), /not right/);
  });

  test("phone codes work as before", async () => {
    const sent = await read(await requestCode(post("code", { phone: "98765 11111", purpose: "customer" })));
    const done = await read(await confirmCode(post("code/verify", { otpId: sent.otpId, phone: "9876511111", code: sent.devCode, purpose: "customer", email: "meena@example.com", kind: "app" })));
    assert.equal(done.account?.phone, "9876511111");
    assert.equal(done.account?.email, "meena@example.com");
  });
});
