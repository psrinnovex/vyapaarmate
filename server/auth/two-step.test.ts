/**
 * The admin's authenticator secret is kept sealed. Needs a local Postgres:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/auth/two-step.test.ts
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { isSealed } from "../secrets";
import { twoStep } from "./flows";
import { createSession, SESSION_COOKIE, type Account } from "./session";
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
});
