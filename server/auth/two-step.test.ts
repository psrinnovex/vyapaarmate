/**
 * The admin's authenticator secret is kept sealed. Needs a local Postgres:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/auth/two-step.test.ts
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { isSealed, open, seal } from "../secrets";
import { finishTwoStepSetup, twoStep, twoStepSetup } from "./flows";
import { createSession, SESSION_COOKIE, type Account } from "./session";
import { sha256 } from "./tokens";
import { totpAt } from "./totp";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

async function adminTries(code: string) {
  const [admin] = await query<Account>("SELECT * FROM vm.account WHERE id = 'a_admin'");
  const { token } = await createSession(admin, `web-admin-${Date.now()}`, "web", false);
  const request = new Request("http://localhost/api/v2/auth/two-step", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${token}`, "x-forwarded-for": "10.0.1.1" },
    body: JSON.stringify({ code })
  });
  return twoStep(request);
}

/** A request from a fresh admin session that has passed the password, not yet the two-step check. */
async function adminRequest(path: string, payload?: unknown) {
  const [admin] = await query<Account>("SELECT * FROM vm.account WHERE id = 'a_admin'");
  const { token } = await createSession(admin, `web-admin-${Date.now()}-${Math.random()}`, "web", false);
  const request = (body?: unknown) =>
    new Request(`http://localhost${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${token}`, "x-forwarded-for": "10.0.1.2" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  return { token, request: request(payload), again: request };
}

const stored = async () => (await query<{ totp_secret: string }>("SELECT totp_secret FROM vm.account WHERE id = 'a_admin'"))[0].totp_secret;

describe("admin two-step sign-in", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  let secret = "";
  before(async () => {
    secret = (await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" }))!.totp;
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("the authenticator secret is stored sealed and still checks codes", async () => {
    const saved = await stored();
    assert.ok(isSealed(saved) && !saved.includes(secret), "not readable in the database");
    assert.equal((await adminTries(totpAt(secret, Date.now()))).status, 200);
    await assert.rejects(adminTries("000000"), /not right/);
  });

  test("a secret saved before sealing works once and is then sealed", async () => {
    await query("UPDATE vm.account SET totp_secret = $1 WHERE id = 'a_admin'", [secret]);
    await query("DELETE FROM vm.attempt");
    assert.equal((await adminTries(totpAt(secret, Date.now()))).status, 200);
    const saved = await stored();
    assert.ok(isSealed(saved) && !saved.includes(secret));
    assert.equal((await adminTries(totpAt(secret, Date.now()))).status, 200);
  });

  test("an admin with no authenticator sets one up once and gets 10 recovery codes", async () => {
    await query("UPDATE vm.account SET totp_secret = NULL WHERE id = 'a_admin'");
    await query("DELETE FROM vm.recovery_code WHERE account_id = 'a_admin'");
    await query("DELETE FROM vm.attempt");
    // Without an authenticator the normal check can't pass
    await assert.rejects(adminTries("123456"), /not right/);
    const { token, request, again } = await adminRequest("/api/v2/auth/two-step/setup");
    const setup = (await (await twoStepSetup(request)).json()) as { needed: boolean; secret: string; uri: string; ticket: string };
    assert.equal(setup.needed, true);
    assert.match(setup.uri, new RegExp(`^otpauth://totp/VyapaarMate%3Aadmin%40pshrinnovex\\.in\\?secret=${setup.secret}&issuer=VyapaarMate$`));
    await assert.rejects(finishTwoStepSetup(again({ secret: setup.secret, ticket: setup.ticket, code: "000000" })), /not right/);
    // A secret the server did not make is refused, even with a good code for it
    const other = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    await assert.rejects(finishTwoStepSetup(again({ secret: other, ticket: setup.ticket, code: totpAt(other, Date.now()) })), /expired/);
    const done = await finishTwoStepSetup(again({ secret: setup.secret, ticket: setup.ticket, code: totpAt(setup.secret, Date.now()) }));
    assert.equal(done.status, 200);
    const { recoveryCodes, next } = (await done.json()) as { recoveryCodes: string[]; next: null };
    assert.equal(next, null);
    assert.equal(new Set(recoveryCodes).size, 10);
    for (const code of recoveryCodes) assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    // Saved sealed, this sign-in is finished, and the new authenticator and codes work from now on
    const saved = await stored();
    assert.ok(isSealed(saved) && !saved.includes(setup.secret));
    const [session] = await query<{ two_step_ok: boolean }>("SELECT two_step_ok FROM vm.session WHERE token_hash = $1", [sha256(token)]);
    assert.equal(session?.two_step_ok, true);
    const hashes = await query<{ code_hash: string }>("SELECT code_hash FROM vm.recovery_code WHERE account_id = 'a_admin'");
    assert.ok(hashes.every((h) => !recoveryCodes.some((code) => h.code_hash.includes(code))), "only hashes are kept");
    assert.equal((await adminTries(totpAt(setup.secret, Date.now()))).status, 200);
    // Once set up, setup offers nothing and can't replace the authenticator
    const later = await adminRequest("/api/v2/auth/two-step/setup");
    assert.deepEqual(await (await twoStepSetup(later.request)).json(), { needed: false });
    await assert.rejects(finishTwoStepSetup(later.again({ secret: setup.secret, ticket: setup.ticket, code: totpAt(setup.secret, Date.now()) })), /already set up/);
    secret = setup.secret;
  });

  test("only a signed-in admin can set up an authenticator", async () => {
    const anyone = new Request("http://localhost/api/v2/auth/two-step/setup");
    await assert.rejects(twoStepSetup(anyone), /Sign in/);
    const [customer] = await query<Account>("SELECT * FROM vm.account WHERE id = 'a_ramesh'");
    const { token } = await createSession(customer, `web-customer-${Date.now()}`, "web", true);
    await assert.rejects(twoStepSetup(new Request("http://localhost/api/v2/auth/two-step/setup", { headers: { cookie: `${SESSION_COOKIE}=${token}` } })), /Sign in/);
  });

  test("a secret sealed with the previous key is sealed with the new one once used", async () => {
    const env = process.env as Record<string, string | undefined>;
    env.VM_SECRETS_KEY = "a".repeat(40);
    await query("UPDATE vm.account SET totp_secret = $1 WHERE id = 'a_admin'", [seal(secret, "totp:a_admin")]);
    env.VM_SECRETS_KEY = "b".repeat(40);
    env.VM_SECRETS_KEY_PREVIOUS = "a".repeat(40);
    await query("DELETE FROM vm.attempt");
    try {
      assert.equal((await adminTries(totpAt(secret, Date.now()))).status, 200);
      assert.equal(open(await stored(), "totp:a_admin").stale, false, "now uses the new key");
      delete env.VM_SECRETS_KEY_PREVIOUS;
      assert.equal((await adminTries(totpAt(secret, Date.now()))).status, 200, "works after the old key is removed");
    } finally {
      delete env.VM_SECRETS_KEY_PREVIOUS;
      delete env.VM_SECRETS_KEY;
    }
  });
});
