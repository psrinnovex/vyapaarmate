/** VM_DATABASE_URL=postgres://...local... node --import tsx --test server/businesses.test.ts */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { pool, query } from "./db";
import { createSession, grantFor, readSession, type Account } from "./auth/session";
import { listBusinesses, sameOwner, switchBusiness } from "./businesses";
import { sendPush } from "./notify/push";
import { push } from "./sync/service";
import { listTeam } from "./team";
import type { Grant } from "./sync/visibility";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
let n = 0;
const mid = () => `m${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}aa`.slice(0, 30);
const register = (name: string, phone: string) => ({
  id: mid(),
  name: "shop.register",
  at: Date.now(),
  args: { name, local: "", script: "te", kind: "bakery", area: "MG Road", city: "Vijayawada", state: "Andhra Pradesh", phone, owner: "Venkata Ramana", legalName: `${name} LLP`, address: "2 MG Road, Benz Circle", gstin: "", fssai: "12345678901234", upi: `${phone}@okaxis`, plan: "FREE", geo: { lat: 16.5062, lng: 80.648 } }
});

async function accountOf(id: string) {
  const [account] = await query<Account>("SELECT id, phone, email, name, role, shop_id, job, totp_secret, password_hash, disabled_at FROM vm.account WHERE id = $1", [id]);
  return account;
}

/** A signed-in browser for the account, as the API sees it. */
async function browserOf(id: string) {
  const { token } = await createSession(await accountOf(id), `dev-${id}`.slice(0, 40), "web", true);
  const request = () => new Request("http://localhost/api/v2/auth/me", { headers: { cookie: `vm_sid=${token}` } });
  return { request, session: async () => (await readSession(request()))! };
}

describe("an owner with more than one business", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("registers a second business, sees both, and switches one device to it", async () => {
    const phone = await browserOf("a_s_sai");
    const other = await browserOf("a_s_sai");
    const owner = await grantFor(phone.request());
    assert.equal(owner.shopId, "s_sai");

    const second = register("Ramana Bakes", "9000000177");
    const [made] = await push(owner, [second]);
    assert.equal(made.ok, true, made.error);
    const shopId = `s_${second.id}`;
    assert.equal((await accountOf("a_s_sai")).shop_id, "s_sai", "the first business stays the one opened by default");

    const list = await listBusinesses(await phone.session());
    assert.deepEqual(list.map((b) => [b.id, b.status, b.current]), [["s_sai", "APPROVED", true], [shopId, "PENDING", false]]);
    assert.equal(list[1].name, "Ramana Bakes");
    assert.deepEqual(list.map((b) => b.phone), ["9000000101", "9000000177"], "each business carries its own mobile");
    assert.ok(list.every((b) => typeof b.logo === "string" && Array.isArray(b.photos)), "each business carries its logo and card photos");

    const switched = await switchBusiness(await phone.session(), shopId);
    assert.equal(switched.shopId, shopId);
    assert.equal((await grantFor(phone.request())).shopId, shopId, "this device now works on the new business");
    assert.equal((await grantFor(other.request())).shopId, "s_sai", "another device stays where it was");
    assert.equal((await listBusinesses(await phone.session())).find((b) => b.current)?.id, shopId);

    // The owner is on the new business's team, and its order alerts reach their business app.
    const team = await listTeam(await phone.session());
    assert.deepEqual(team.map((p) => [p.id, p.role]), [["a_s_sai", "Owner"]]);
    await query("INSERT INTO vm.push_token (token, account_id, platform, app) VALUES ('tok-owner-business', 'a_s_sai', 'android', 'business')");
    assert.equal(await sendPush({ to: { shopStaff: shopId }, title: "New order", body: "test" }), 1);

    await switchBusiness(await phone.session(), "s_sai");
    assert.equal((await grantFor(phone.request())).shopId, "s_sai");

    // The team reviewing the new business sees what else its owner runs; nobody else does.
    const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web" };
    assert.deepEqual((await sameOwner(admin, shopId)).map((b) => [b.id, b.status]), [["s_sai", "APPROVED"]]);
    await assert.rejects(sameOwner(owner, shopId), /VyapaarMate team/);
  });

  test("nobody switches to a business they don't own, and staff can't register one", async () => {
    const phone = await browserOf("a_s_sai");
    await assert.rejects(switchBusiness(await phone.session(), "s_glow"), /not one of your businesses/);
    await query("INSERT INTO vm.account (id, phone, name, role, shop_id, job) VALUES ('a_staff_ravi', '9000022233', 'Ravi', 'staff', 's_sai', 'Cashier')");
    const staff: Grant = { accountId: "a_staff_ravi", role: "staff", shopId: "s_sai", phone: "9000022233", device: "ravi-phone" };
    const [refused] = await push(staff, [register("Ravi Snacks", "9000022233")]);
    assert.equal(refused.ok, false);
    assert.match(refused.error ?? "", /team/);
    const staffPhone = await browserOf("a_staff_ravi");
    assert.deepEqual((await listBusinesses(await staffPhone.session())).map((b) => [b.id, b.role]), [["s_sai", "staff"]]);
    await assert.rejects(switchBusiness(await staffPhone.session(), "s_sai"), /not one of your businesses/);
  });

  test("how many businesses an owner may add follows their best plan: Free 1, Growth 3, Pro 10", async () => {
    await query("INSERT INTO vm.account (id, phone, name, role) VALUES ('a_limit_owner', '9000044455', 'Suresh', 'customer')");
    const customer: Grant = { accountId: "a_limit_owner", role: "customer", shopId: null, phone: "9000044455", device: "suresh-phone" };
    const first = register("Suresh Bakes", "9000044455");
    assert.equal((await push(customer, [first]))[0].ok, true);
    const owner: Grant = { ...customer, role: "owner", shopId: `s_${first.id}` };
    const [refused] = await push(owner, [register("Suresh Snacks", "9000044455")]);
    assert.equal(refused.ok, false, "Free covers one business");
    assert.match(refused.error ?? "", /^Free covers 1 business/);
    await query("INSERT INTO vm.subscription (shop_id, plan, cycle, status, period_start, period_end) VALUES ($1, 'growth', 'month', 'active', now(), now() + interval '1 month') ON CONFLICT (shop_id) DO UPDATE SET plan = 'growth', status = 'active'", [`s_${first.id}`]);
    assert.equal((await push(owner, [register("Suresh Snacks", "9000044455")]))[0].ok, true);
    assert.equal((await push(owner, [register("Suresh Sweets", "9000044455")]))[0].ok, true);
    const [fourth] = await push(owner, [register("Suresh Cakes", "9000044455")]);
    assert.equal(fourth.ok, false, "Growth covers three");
    assert.match(fourth.error ?? "", /^Growth covers up to 3 businesses/);
    const phone = await browserOf("a_limit_owner");
    assert.deepEqual((await listBusinesses(await phone.session())).map((b) => b.plan), ["growth", "free", "free"], "each business carries its own plan");
  });

  test("a customer who registers becomes its owner, with the business listed", async () => {
    await query("INSERT INTO vm.account (id, phone, name, role) VALUES ('a_new_owner', '9000033344', 'Lakshmi', 'customer')");
    const customer: Grant = { accountId: "a_new_owner", role: "customer", shopId: null, phone: "9000033344", device: "lakshmi-phone" };
    const first = register("Lakshmi Sweets", "9000033344");
    const [made] = await push(customer, [first]);
    assert.equal(made.ok, true, made.error);
    const account = await accountOf("a_new_owner");
    assert.deepEqual([account.role, account.shop_id], ["owner", `s_${first.id}`]);
    const phone = await browserOf("a_new_owner");
    assert.deepEqual((await listBusinesses(await phone.session())).map((b) => [b.id, b.current]), [[`s_${first.id}`, true]]);
  });
});
