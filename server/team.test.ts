/** VM_DATABASE_URL=postgres://...local... node --import tsx --test server/team.test.ts */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { pool, query } from "./db";
import type { Account, Session } from "./auth/session";
import { addPerson, listTeam, removePerson, updatePerson } from "./team";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

async function sessionOf(id: string): Promise<Session> {
  const [account] = await query<Account>("SELECT id, phone, email, name, role, shop_id, job, totp_secret, password_hash, disabled_at FROM vm.account WHERE id = $1", [id]);
  await query("INSERT INTO vm.session (token_hash, account_id, device, kind, expires_at) VALUES ($1, $2, 'test', 'web', now() + interval '1 day') ON CONFLICT DO NOTHING", [`h_${id}`, id]);
  return { account, tokenHash: `h_${id}`, device: "test", kind: "web", twoStepOk: true };
}

describe("a business's team", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("the owner adds, renames and removes staff; a removed person is signed out", async () => {
    const owner = await sessionOf("a_s_sai");
    const id = await addPerson(owner, { name: "Srinivas", phone: "99887 66554", job: "Manager" });
    const team = await listTeam(owner);
    assert.ok(team.some((p) => p.id === id && p.role === "Manager" && p.phone === "9988766554"));
    const invite = await query("SELECT 1 FROM vm.job WHERE kind = 'team.invite' AND payload->>'phone' = '9988766554'");
    assert.equal(invite.length, 1, "they get a WhatsApp invite");

    const manager = await sessionOf(id);
    await updatePerson(manager, id, {}).catch(() => undefined);
    const helper = await addPerson(manager, { name: "Ravi", phone: "9000011122", job: "Service staff" });
    await assert.rejects(addPerson(await sessionOf(helper), { name: "X", phone: "9000011123", job: "Cashier" }), /owner or a manager/);
    await assert.rejects(addPerson(owner, { name: "Again", phone: "9000011122", job: "Cashier" }), /already on your team/);
    await assert.rejects(addPerson(await sessionOf("a_s_glow"), { name: "Poach", phone: "9000011122", job: "Cashier" }), /another business/);

    await updatePerson(owner, helper, { job: "Kitchen" });
    assert.equal((await listTeam(owner)).find((p) => p.id === helper)?.role, "Kitchen");
    await removePerson(owner, helper);
    const [gone] = await query<{ role: string; sessions: number }>("SELECT role, (SELECT count(*)::int FROM vm.session WHERE account_id = $1) AS sessions FROM vm.account WHERE id = $1", [helper]);
    assert.deepEqual(gone, { role: "customer", sessions: 0 });
    await assert.rejects(removePerson(owner, "a_s_sai"), /yourself/);
  });
});
