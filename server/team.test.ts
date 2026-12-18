/** VM_DATABASE_URL=postgres://...local... node --import tsx --test server/team.test.ts */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { pool, query } from "./db";
import type { Account, Session } from "./auth/session";
import { confirmCode, requestCode } from "./auth/flows";
import { addPerson, listTeam, removePerson, updatePerson } from "./team";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const post = (path: string, data: unknown) =>
  new Request(`http://localhost/api/v2/auth/${path}`, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": "10.0.9.1" }, body: JSON.stringify(data) });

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

  test("someone with no mobile number is invited by email, gets a sign-in link and signs in with an email code", async () => {
    const owner = await sessionOf("a_s_sai");
    await assert.rejects(addPerson(owner, { name: "Meena", job: "Cashier" }), /mobile number or email/);
    await assert.rejects(addPerson(owner, { name: "Meena", email: "meena@", job: "Cashier" }), /email address/);
    const id = await addPerson(owner, { name: "Meena", phone: "", email: " Meena@Example.com ", job: "Cashier" });
    const [made] = await query<{ phone: string | null; email: string; role: string; shop_id: string; job: string }>("SELECT phone, email, role, shop_id, job FROM vm.account WHERE id = $1", [id]);
    assert.deepEqual(made, { phone: null, email: "meena@example.com", role: "staff", shop_id: "s_sai", job: "Cashier" });
    const person = (await listTeam(owner)).find((p) => p.id === id);
    assert.equal(person?.email, "meena@example.com");
    assert.equal(person?.phone, null);

    const [invite] = await query<{ payload: Record<string, string> }>("SELECT payload FROM vm.job WHERE kind = 'team.invite' AND payload->>'email' = 'meena@example.com'");
    assert.ok(invite, "they get an email invite");
    assert.equal(invite.payload.phone, undefined);
    assert.match(invite.payload.url, /\/console\/sign-in#email=meena%40example\.com$/);
    assert.equal(invite.payload.job, "Cashier");

    await assert.rejects(addPerson(owner, { name: "Again", email: "meena@example.com", job: "Kitchen" }), /already on your team/);
    await assert.rejects(addPerson(await sessionOf("a_s_glow"), { name: "Poach", email: "meena@example.com", job: "Cashier" }), /another business/);

    await query("DELETE FROM vm.otp WHERE phone = 'meena@example.com'");
    const sent = (await (await requestCode(post("code", { email: "meena@example.com", purpose: "business" }))).json()) as { otpId: string; devCode: string };
    const signed = (await (await confirmCode(post("code/verify", { otpId: sent.otpId, email: "meena@example.com", code: sent.devCode, purpose: "business", kind: "web" }))).json()) as { account: { id: string; shopId: string } };
    assert.equal(signed.account.id, id);
    assert.equal(signed.account.shopId, "s_sai");

    // A customer who already has an account with that email joins the team with it.
    await query("INSERT INTO vm.account (id, email, name, role) VALUES ('a_t_cust', 'kavya@example.com', 'Kavya', 'customer') ON CONFLICT DO NOTHING");
    assert.equal(await addPerson(owner, { name: "Kavya R", email: "kavya@example.com", job: "Receptionist" }), "a_t_cust");
    await removePerson(owner, id);
    await removePerson(owner, "a_t_cust");
  });
});
