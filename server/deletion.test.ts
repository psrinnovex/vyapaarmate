/** VM_DATABASE_URL=postgres://...local... node --import tsx --test server/deletion.test.ts */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "./dev/seed";
import { pool, query } from "./db";
import { createSession, type Account } from "./auth/session";
import { checkDeletionCode, confirmDeletion, deleteSignedIn, deletionPlan, deletionTicket, sendDeletionCode, signedInPlan, ticketAccount } from "./deletion";
import { push } from "./sync/service";
import { grantFor } from "./auth/session";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const post = (path: string, data: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost/api/v2/account/delete${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(data) });
const read = async (response: Response) => (await response.json()) as Record<string, unknown>;

async function accountOf(id: string) {
  const [account] = await query<Account>("SELECT id, phone, email, name, role, shop_id, job, totp_secret, password_hash, disabled_at FROM vm.account WHERE id = $1", [id]);
  return account;
}

/** The code flow on /delete-account: send, check, and the ticket it gives. */
async function codeFor(to: { phone: string } | { email: string }) {
  const sent = await read(await sendDeletionCode(post("/code", to)));
  assert.equal(typeof sent.devCode, "string", "codes are shown in development");
  return read(await checkDeletionCode(post("/check", { ...to, otpId: sent.otpId, code: sent.devCode })));
}

const deletions = () => query<{ data: { who: string; what: string } }>("SELECT data FROM vm.row WHERE tbl = 'deletions' ORDER BY data->>'at'");

describe("deleting an account", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("a customer deletes their account from the website with a code", async () => {
    const plan = await codeFor({ phone: "9000001001" });
    assert.equal(plan.role, "customer");
    assert.equal(plan.blocked, null);
    const done = await read(await confirmDeletion(post("/confirm", { ticket: plan.ticket })));
    assert.equal(done.ok, true);
    assert.equal(await accountOf("a_ramesh"), undefined);
    const [record] = (await deletions()).slice(-1);
    assert.equal(record.data.who, "Customer ••••••1001");
    assert.match(record.data.what, /orders stay with the shops/);
    await assert.rejects(confirmDeletion(post("/confirm", { ticket: plan.ticket })), { status: 404 }, "a used ticket does nothing more");
  });

  test("numbers with no account, and team accounts, get no code", async () => {
    await assert.rejects(sendDeletionCode(post("/code", { phone: "9876500000" })), { status: 404 });
    await assert.rejects(sendDeletionCode(post("/code", { email: "admin@pshrinnovex.in" })), { status: 403 });
    await assert.rejects(sendDeletionCode(post("/code", { phone: "12345" })), { status: 400 });
  });

  test("a ticket that is changed or older than 10 minutes is refused", () => {
    const now = Date.now();
    const ticket = deletionTicket("a_s_sai", now);
    assert.equal(ticketAccount(ticket, now), "a_s_sai");
    assert.throws(() => ticketAccount(ticket.replace("a_s_sai", "a_s_anna"), now), { status: 400 });
    assert.throws(() => ticketAccount(`${ticket.slice(0, -2)}xx`, now), { status: 400 });
    assert.throws(() => ticketAccount("nothing", now), { status: 400 });
    assert.throws(() => ticketAccount(ticket, now + 11 * 60_000), { status: 400, message: /more than 10 minutes/ });
  });

  test("an owner with open orders is asked to finish them first", async () => {
    const plan = await deletionPlan("a_s_sai");
    assert.equal(plan.role, "owner");
    assert.deepEqual(plan.businesses.map((b) => b.id), ["s_sai"]);
    assert.match(plan.blocked ?? "", /^Finish or cancel the \d+ open orders? at .+ first, then delete your account$/);
    const checked = await codeFor({ phone: "9000000101" });
    assert.equal(checked.blocked, plan.blocked);
    await assert.rejects(confirmDeletion(post("/confirm", { ticket: checked.ticket })), { status: 409 });
    assert.ok(await accountOf("a_s_sai"), "nothing was deleted");
  });

  test("an owner's business closes with the account; bills stay", async () => {
    const owner = await grantFor(new Request("http://localhost/", { headers: { authorization: `Bearer ${(await createSession(await accountOf("a_s_sai"), "dev-owner-1", "app", true)).token}` } }));
    // Finish the open orders, then give the shop a team member, payment keys, AutoPay, a fee balance and a month paid ahead.
    await query("UPDATE vm.row SET data = jsonb_set(data, '{status}', '\"DELIVERED\"') WHERE tbl = 'orders' AND shop_id = 's_sai' AND data->>'status' NOT IN ('DELIVERED', 'CANCELLED')");
    await query("INSERT INTO vm.account (id, phone, name, role, shop_id, job) VALUES ('a_helper', '9000002002', 'Lakshmi', 'staff', 's_sai', 'counter')");
    await query("INSERT INTO vm.gateway_account (shop_id, provider, status) VALUES ('s_sai', 'sandbox', 'active')");
    await query("UPDATE vm.subscription SET renewal = 'autopay', mandate_ref = 'sbx_mandate_1', mandate_status = 'active' WHERE shop_id = 's_sai'");
    // A ₹150 welcome credit and a ₹200 top-up, ₹250 left: only the top-up comes back.
    await query("DELETE FROM vm.fee_ledger WHERE shop_id = 's_sai'");
    await query("INSERT INTO vm.fee_ledger (id, shop_id, kind, amount_paise) VALUES ('fl_welcome', 's_sai', 'welcome', 15000), ('fl_topup', 's_sai', 'topup', 20000)");
    await query("INSERT INTO vm.fee_account (shop_id, balance_paise) VALUES ('s_sai', 25000) ON CONFLICT (shop_id) DO UPDATE SET balance_paise = 25000");
    await query(
      `INSERT INTO vm.billing_order (id, shop_id, kind, plan, cycle, lines, base_paise, gst_paise, total_paise, method, provider, status, period_start, period_end, expires_at)
       VALUES ('bo_ahead', 's_sai', 'renew', 'growth', 'month', '[]', 49900, 8982, 58882, 'once', 'sandbox', 'paid', now() + interval '29 days', now() + interval '59 days', now())`
    );
    const bills = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.row WHERE tbl = 'orders' AND shop_id = 's_sai'");

    await query("UPDATE vm.otp SET created_at = now() - interval '1 minute'"); // past the 30 seconds between codes
    const checked = await codeFor({ phone: "9000000101" });
    assert.equal(checked.blocked, null);
    const done = await read(await confirmDeletion(post("/confirm", { ticket: checked.ticket })));
    assert.deepEqual((done.businesses as { id: string }[]).map((b) => b.id), ["s_sai"]);

    assert.equal(await accountOf("a_s_sai"), undefined);
    const [shop] = await query<{ data: { status: string; open: boolean; plan: string } }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = 's_sai'");
    assert.equal(shop.data.status, "CLOSED");
    assert.equal(shop.data.open, false);
    assert.equal(shop.data.plan, "FREE");
    const [sub] = await query<{ plan: string; mandate_status: string; period_end: Date | null }>("SELECT plan, mandate_status, period_end FROM vm.subscription WHERE shop_id = 's_sai'");
    assert.deepEqual([sub.plan, sub.mandate_status, sub.period_end], ["free", "cancelled", null]);
    assert.equal((await query("SELECT 1 FROM vm.gateway_account WHERE shop_id = 's_sai'")).length, 0);
    const helper = await accountOf("a_helper");
    assert.deepEqual([helper.role, helper.shop_id], ["customer", null], "staff leave the team and keep a customer sign-in");
    assert.deepEqual(await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.row WHERE tbl = 'orders' AND shop_id = 's_sai'"), bills, "bills stay");

    const [record] = (await deletions()).slice(-1);
    assert.equal(record.data.who, "Owner ••••••0101");
    assert.match(record.data.what, /closed; bills and invoices kept; to do: refund the ₹200 order-fee balance; to do: refund ₹588\.82 paid for a period not started/);

    // A closed business takes no orders, and its old device can't open it again.
    const [opened] = await push(owner, [{ id: "mopen0000000000000000000001", name: "shop.open", at: Date.now(), args: { shopId: "s_sai", open: true } }]);
    assert.equal(opened.ok, false);
  });

  test("staff delete their own sign-in from the app after a fresh code", async () => {
    await query("INSERT INTO vm.account (id, phone, name, role, shop_id, job) VALUES ('a_cook', '9000002003', 'Ravi', 'staff', 's_anna', 'kitchen')");
    const { token } = await createSession(await accountOf("a_cook"), "dev-cook-1", "app", true);
    const app = (method: string) => new Request("http://localhost/api/v2/account/delete", { method, headers: { authorization: `Bearer ${token}` } });
    const plan = await read(await signedInPlan(app("GET")));
    assert.equal(plan.role, "staff");
    assert.equal(typeof plan.team, "string");

    await query("UPDATE vm.session SET created_at = now() - interval '11 minutes' WHERE account_id = 'a_cook'");
    await assert.rejects(deleteSignedIn(app("POST")), { status: 401 });
    await query("UPDATE vm.session SET created_at = now() WHERE account_id = 'a_cook'");
    const done = await read(await deleteSignedIn(app("POST")));
    assert.equal(done.ok, true);
    assert.equal(await accountOf("a_cook"), undefined);
    const [record] = (await deletions()).slice(-1);
    assert.match(record.data.what, /^Sign-in deleted; left .+'s team$/);
  });
});
