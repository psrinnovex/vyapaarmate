/**
 * What an Admin changes in Settings, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/admin/platform.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";
import { GET as platformRoute } from "@/app/api/v2/platform/route";
import { GET as versionRoute } from "@/app/api/v2/app/version/route";
import { MONTHLY_PRICE } from "@/features/billing/plans";
import { COMPANY } from "@/features/company";
import { istStart, ORDERS_PAUSED, platformFacts, setPlatform } from "@/features/platform";
import { requestCode } from "../auth/flows";
import { newTotpSecret, totpAt } from "../auth/totp";
import { payee } from "../billing/direct";
import { subscriptionOf, quoteFor } from "../billing/service";
import { pool, query } from "../db";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { HttpError, route } from "../http";
import { cashfree } from "../payments/cashfree";
import { providerName } from "../payments/provider";
import { gatewayKeys } from "../payments/settings";
import { loadPlatform } from "../platform";
import { resealOld } from "../reseal";
import { push } from "../sync/service";
import type { Grant } from "../sync/visibility";
import { cancelPrices, planPrices, removeGateway, saveAppRule, saveCompany, saveGateway, saveNotice, savePayee } from "./platform";
import { consoleSettings } from "./settings";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const DAY = 86_400_000;

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya", job: null };
const lead: Grant = { ...admin, job: "Support lead" };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const customer: Grant = { accountId: null, role: "customer", shopId: null, phone: "9812345670", device: "customer-1" };
const says = (status: number, words: RegExp) => (e: unknown) => e instanceof HttpError && e.status === status && words.test(e.message);

const lastAudit = async () => (await query<{ kind: string; did: string }>("SELECT kind, did FROM vm.audit ORDER BY id DESC LIMIT 1"))[0];
const jobs = (kind: string) => query<{ payload: Record<string, string> }>("SELECT payload FROM vm.job WHERE kind = $1 ORDER BY id", [kind]);

describe("What an Admin changes in Settings", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  const secret = newTotpSecret();
  const code = () => totpAt(secret, Date.now());
  const checkKeys = cashfree.checkKeys;

  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    await query("UPDATE vm.account SET totp_secret = $1 WHERE id = 'a_admin'", [secret]);
  });
  beforeEach(async () => {
    await query("DELETE FROM vm.platform_setting");
    await query("DELETE FROM vm.job");
    await query("DELETE FROM vm.attempt");
    await loadPlatform({ fresh: true });
  });
  after(async () => {
    cashfree.checkKeys = checkKeys;
    setPlatform(null);
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("only an Admin changes them", async () => {
    await assert.rejects(saveCompany(lead, { phone: "9876543210" }), says(403, /Admin/));
    await assert.rejects(planPrices(lead, { growth: 14_900, pro: 49_900, from: Date.now() }), says(403, /Admin/));
    await assert.rejects(savePayee(owner, { name: null, upi: "x@upi", bankAccount: null, ifsc: null, bankName: null, phone: null, code: code() }), says(403, /team/));
  });

  test("company details are checked, saved with an audit entry and used at once", async () => {
    await assert.rejects(saveCompany(admin, { gstin: "37ABCDE1234F1Z0" }), says(400, /last character/));
    await assert.rejects(saveCompany(admin, { cin: "12345" }), says(400, /21 characters/));
    await assert.rejects(saveCompany(admin, { grievancePhone: "12345" }), says(400, /10-digit/));
    await saveCompany(admin, { grievanceName: " Priya  Rao ", grievancePhone: "+91 98765 43210", courtsCity: "Bengaluru" });
    assert.deepEqual([COMPANY.grievanceName, COMPANY.grievancePhone, COMPANY.courtsCity], ["Priya Rao", "9876543210", "Bengaluru"]);
    const entry = await lastAudit();
    assert.equal(entry.kind, "settings");
    assert.match(entry.did, /Grievance officer set to Priya Rao/);
    await assert.rejects(saveCompany(admin, { courtsCity: "Bengaluru" }), says(400, /Nothing changed/));
    await saveCompany(admin, { courtsCity: "" });
    assert.notEqual(COMPANY.courtsCity, "Bengaluru");
    const open = await (await platformRoute()).json();
    assert.equal(open.company.grievanceName, "Priya Rao");
  });

  test("a lower price is charged from today, a rise from its day, and shops on paid plans are told", async () => {
    const sub = await subscriptionOf("s_sai");
    const free = { ...sub, plan: "free" as const, status: "active" as const, founding: false, price_lock_until: null, period_start: null, period_end: null };
    await query("UPDATE vm.subscription SET plan = 'growth', founding = false WHERE shop_id = 's_sai'");
    await planPrices(admin, { growth: 14_900, pro: 49_900, from: Date.now() });
    assert.equal(MONTHLY_PRICE.growth, 14_900);
    const quote = quoteFor(free, { plan: "growth", cycle: "month" }, Date.now());
    assert.equal(quote.total, Math.round(14_900 * 1.18));
    assert.equal(quote.lines[0].amount, 14_900);
    const told = (await jobs("billing.notify")).filter((j) => j.payload.shopId === "s_sai");
    assert.equal(told.length, 1);
    assert.match(told[0].payload.body, /Growth ₹149 and Pro ₹499/);

    await assert.rejects(planPrices(admin, { growth: 19_900, pro: 49_900, from: Date.now() + 5 * DAY }), says(400, /30 days/));
    const from = istStart(Date.now()) + 35 * DAY;
    await planPrices(admin, { growth: 19_900, pro: 59_900, from });
    assert.equal(MONTHLY_PRICE.growth, 14_900, "not yet");
    assert.equal(quoteFor(free, { plan: "pro", cycle: "month" }, from + DAY).base, 59_900);
    assert.equal((await consoleSettings(admin)).edit.prices.next?.pro, 59_900);
    await cancelPrices(admin);
    assert.equal((await consoleSettings(admin)).edit.prices.next, null);
    assert.equal(MONTHLY_PRICE.growth, 14_900, "the change already in force stays");
  });

  test("payment keys need a fresh code, are checked with Cashfree, sealed, never shown, and every Admin is told", async () => {
    cashfree.checkKeys = async ({ secret: s }) => (s.includes("bad") ? null : "production");
    const keys = { appId: "1234567890abcdef", secret: "cfsk_ma_prod_0123456789" };
    await assert.rejects(saveGateway(admin, { ...keys, code: "000000" }), says(400, /code is not right/));
    await assert.rejects(saveGateway(admin, { ...keys, secret: "cfsk_bad_0123456789", code: code() }), says(400, /accept/));
    assert.equal(providerName(), "sandbox");
    await saveGateway(admin, { ...keys, code: code() });
    assert.equal(providerName(), "cashfree");
    assert.deepEqual(gatewayKeys(), { ...keys, mode: "production" });
    const [row] = await query<{ value: Record<string, string> }>("SELECT value FROM vm.platform_setting WHERE key = 'gateway'");
    assert.ok(!JSON.stringify(row.value).includes(keys.secret) && !JSON.stringify(row.value).includes(keys.appId), "sealed in the database");
    const seen = JSON.stringify([await consoleSettings(admin), await lastAudit(), await jobs("admin.alert"), platformFacts()]);
    assert.ok(!seen.includes(keys.secret) && !seen.includes(keys.appId), "never shown again");
    assert.equal((await jobs("admin.alert")).length, 1);
    await removeGateway(admin, code());
    assert.equal(providerName(), "sandbox");
    assert.equal(gatewayKeys(), null);
  });

  test("saved keys are sealed again after the secrets key changes", async () => {
    cashfree.checkKeys = async () => "production";
    const saved = { ...process.env };
    try {
      process.env.VM_SECRETS_KEY = "old-secrets-key-with-more-than-32-letters";
      await saveGateway(admin, { appId: "1234567890abcdef", secret: "cfsk_ma_prod_0123456789", code: code() });
      process.env.VM_SECRETS_KEY = "new-secrets-key-with-more-than-32-letters";
      process.env.VM_SECRETS_KEY_PREVIOUS = "old-secrets-key-with-more-than-32-letters";
      await resealOld();
      delete process.env.VM_SECRETS_KEY_PREVIOUS;
      await loadPlatform({ fresh: true });
      assert.equal(gatewayKeys()?.secret, "cfsk_ma_prod_0123456789");
    } finally {
      process.env = saved;
    }
  });

  test("wrong codes lock the change after a few tries", async () => {
    const wrong = { name: null, upi: "vyapaarmate@okaxis", bankAccount: null, ifsc: null, bankName: null, phone: null, code: "000000" };
    for (let i = 0; i < 6; i++) await assert.rejects(savePayee(admin, wrong), says(400, /not right/));
    await assert.rejects(savePayee(admin, { ...wrong, code: code() }), says(429, /Too many/));
    assert.equal(payee().upi, null);
  });

  test("where shops pay us is checked, saved and shown", async () => {
    const input = { name: "PSHR Innovex", upi: "vyapaarmate@okaxis", bankAccount: "1234 5678 9012", ifsc: "hdfc0001234", bankName: "HDFC Bank", phone: "98765 43210" };
    await assert.rejects(savePayee(admin, { ...input, ifsc: null, code: code() }), says(400, /both/));
    await assert.rejects(savePayee(admin, { ...input, upi: "nobank", code: code() }), says(400, /UPI ID/));
    await savePayee(admin, { ...input, code: code() });
    assert.deepEqual(payee(), { name: "PSHR Innovex", upi: "vyapaarmate@okaxis", bank: { account: "123456789012", ifsc: "HDFC0001234", bank: "HDFC Bank" }, phone: "9876543210" });
    assert.match((await lastAudit()).did, /account ending 9012/);
    assert.equal((await jobs("admin.alert")).length, 1);
  });

  test("each app has its own oldest version; apps that don't say which they are get the lower one", async () => {
    await assert.rejects(saveAppRule(admin, "customer", { min: "7.0.0", link: null }), says(400, /newest app/));
    await saveAppRule(admin, "customer", { min: "1.0.7", link: "https://example.com/customer.apk" });
    await saveAppRule(admin, "business", { min: "1.0.6", link: "" });
    assert.deepEqual(platformFacts().apps, { customer: { min: "1.0.7", link: "https://example.com/customer.apk" }, business: { min: "1.0.6", link: null } });
    assert.deepEqual(await (await versionRoute()).json(), { min: "1.0.6" });
  });

  test("a notice goes up and comes down", async () => {
    await assert.rejects(saveNotice(admin, { text: "Payments are slow today", to: "both", until: Date.now() - 1 }), says(400, /still to come/));
    await saveNotice(admin, { text: "Payments are slow today", to: "both", until: Date.now() + DAY });
    assert.equal(platformFacts().notice?.text, "Payments are slow today");
    await saveNotice(admin, null);
    assert.equal(platformFacts().notice, null);
  });

  test("pausing orders stops customers and not the counter; pausing sign-ups stops only new people", async () => {
    const item = (await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'items' AND shop_id = 's_sai' LIMIT 1"))[0].id;
    const m = (name: string, args: unknown) => ({ id: randomUUID().replaceAll("-", ""), name, args, at: Date.now() }) as never;
    const set = async (key: string, on: boolean) => {
      const [result] = await push(admin, [m("switch.set", { key, on, note: "Testing" })]);
      assert.equal(result.ok, true, result.error);
      await loadPlatform({ fresh: true });
    };
    await set("orders", false);
    assert.equal(platformFacts().paused.orders, true);
    const place = { shopId: "s_sai", customer: { name: "Asha", phone: customer.phone, updates: false, offers: false }, type: "PICKUP", lines: [{ itemId: item, qty: 1 }], method: "UPI" };
    const [refused] = await push(customer, [m("order.place", place)]);
    assert.equal(refused.error, ORDERS_PAUSED);
    const [counter] = await push(owner, [m("order.counter", { shopId: "s_sai", lines: [{ itemId: item, qty: 1 }], type: "PICKUP", method: "CASH", done: true })]);
    assert.equal(counter.ok, true, counter.error);
    await set("orders", true);
    const [placed] = await push(customer, [m("order.place", place)]);
    assert.notEqual(placed.error, ORDERS_PAUSED);

    await set("signups", false);
    const ask = (phone: string) => route(requestCode)(new Request("http://localhost/api/v2/auth/otp", { method: "POST", body: JSON.stringify({ phone, purpose: "customer" }) }));
    const stranger = await ask("9333344444");
    assert.equal(stranger.status, 503);
    assert.match((await stranger.json()).error, /New accounts are paused/);
    await query("INSERT INTO vm.account (id, phone, name, role) VALUES ('a_known', '9333355555', 'Ravi', 'customer') ON CONFLICT DO NOTHING");
    assert.equal((await ask("9333355555")).status, 200);
    await set("signups", true);
    assert.equal((await ask("9333344444")).status, 200);
  });
});
