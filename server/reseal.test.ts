/**
 * After the secrets key changes, the daily clean-up seals every stored key again with the new one.
 * Needs a local Postgres:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/reseal.test.ts
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { pool, query } from "./db";
import { handlers } from "./jobs/handlers";
import { pushKey, sealPushToken } from "./notify/push";
import { resealOld } from "./reseal";
import { open, seal } from "./secrets";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const env = process.env as Record<string, string | undefined>;
const OLD = "o".repeat(40);
const NEW = "n".repeat(40);
const TOKEN = "ExponentPushToken[reseal]";

type Stored = { app_id: string; secret_sealed: string; totp_secret: string; token_sealed: string };
async function stored() {
  const [row] = await query<Stored>(
    `SELECT g.app_id, g.secret_sealed, a.totp_secret, t.token_sealed
       FROM vm.gateway_account g, vm.account a, vm.push_token t
      WHERE g.shop_id = 's_sai' AND a.id = 'a_admin' AND t.token = $1`,
    [pushKey(TOKEN)]
  );
  return row;
}

describe("sealing again after a key change", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    env.VM_SECRETS_KEY = OLD;
    await query(
      `INSERT INTO vm.gateway_account (shop_id, provider, status, app_id, secret_sealed, mode) VALUES ('s_sai', 'cashfree', 'active', $1, $2, 'sandbox')
       ON CONFLICT (shop_id) DO UPDATE SET app_id = EXCLUDED.app_id, secret_sealed = EXCLUDED.secret_sealed`,
      [seal("TEST1234APPID", "s_sai:app"), seal("cfsk_ma_test_abc", "s_sai")]
    );
    await query("UPDATE vm.account SET totp_secret = $1 WHERE id = 'a_admin'", [seal("JBSWY3DPEHPK3PXP", "totp:a_admin")]);
    await query("INSERT INTO vm.push_token (token, token_sealed, account_id, platform, app) VALUES ($1, $2, 'a_ramesh', 'android', 'customer') ON CONFLICT (token) DO NOTHING", [pushKey(TOKEN), sealPushToken(TOKEN)]);
  });
  after(async () => {
    delete env.VM_SECRETS_KEY;
    delete env.VM_SECRETS_KEY_PREVIOUS;
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("nothing changes while there is no previous key", async () => {
    const before = await stored();
    assert.equal(await resealOld(), 0);
    assert.deepEqual(await stored(), before);
  });

  test("the daily clean-up seals every key again, and they open once the old key is removed", async () => {
    env.VM_SECRETS_KEY = NEW;
    env.VM_SECRETS_KEY_PREVIOUS = OLD;
    const old = await stored();
    await handlers.retention({ id: "0", kind: "retention", shop_id: null, payload: {}, attempts: 1 });
    const now = await stored();
    for (const column of Object.keys(old) as (keyof Stored)[]) assert.notEqual(now[column], old[column], `${column} sealed again`);
    assert.equal(await resealOld(), 0, "a second run finds nothing left");
    delete env.VM_SECRETS_KEY_PREVIOUS;
    assert.equal(open(now.app_id, "s_sai:app").value, "TEST1234APPID");
    assert.equal(open(now.secret_sealed, "s_sai").value, "cfsk_ma_test_abc");
    assert.equal(open(now.totp_secret, "totp:a_admin").value, "JBSWY3DPEHPK3PXP");
    assert.equal(open(now.token_sealed, "push").value, TOKEN);
  });
});
