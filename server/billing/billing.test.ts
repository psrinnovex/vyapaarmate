/**
 * Plans and payments end to end on the built-in test gateway, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/billing/billing.test.ts
 * Skipped without a local database. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { DAY, monthsLater } from "@/features/billing/plans";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { runJobs } from "../jobs/run";
import { receiveWebhook, recordWebhook } from "../payments/events";
import { checkOrderJob, connectKeys, disconnect, gatewayAccount, onOrderPayment, refundCheckJob, startOrderPayment } from "../payments/orders";
import { sandboxAct, signSandbox } from "../payments/sandbox";
import { addPerson } from "../team";
import { push } from "../sync/service";
import type { Grant } from "../sync/visibility";
import type { Session } from "../auth/session";
import { advance, billingDetails, cancel, foundingLeft, grantFounding, invoice, longDate, quoteFor, scheduleChange, startCheckout, stopAutopay, subscriptionOf, summary, syncShop, type Invoice } from "./service";
import { couponFor, redeemCoupon } from "./coupons";
import { feeSummary, syncOrderFees } from "./fees";
import { onTopupPayment, startTopup, topupOf } from "./topup";
import { splitGst, stateCode, validGstin } from "./gst";

process.env.VM_SANDBOX_DELIVERY = "inline";
process.env.VM_SANDBOX_SETTLE_SECONDS = "0";
process.env.VM_COMPANY_STATE_CODE = "37";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
let n = 0;
const mid = () => `b${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}aa`.slice(0, 30);
const m = (name: string, args: unknown) => ({ id: mid(), name, args, at: Date.now() });
const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web" };
const settle = async () => {
  for (let i = 0; i < 6; i++) if (!(await runJobs({ deadlineMs: 5_000 }))) break;
};

/** A new approved shop with its owner. */
async function newShop(name: string, city: string, state: string, phone: string): Promise<Grant> {
  const accountId = `a_${phone}`;
  await query("INSERT INTO vm.account (id, phone, name, role) VALUES ($1, $2, $3, 'customer') ON CONFLICT DO NOTHING", [accountId, phone, name]);
  const customer: Grant = { accountId, role: "customer", shopId: null, phone, device: `${phone}-phone` };
  const register = m("shop.register", { name, local: "", script: "te", kind: "tiffin", area: "Main Road", city, state, phone, owner: name, legalName: `${name} Foods`, address: "1 Main Road", gstin: "", fssai: "12345678901234", upi: `${phone}@okaxis`, plan: "PRO", geo: { lat: 12.9716, lng: 77.5946 } });
  const [made] = await push(customer, [register]);
  assert.equal(made.ok, true, made.error);
  const shopId = `s_${register.id}`;
  const [approved] = await push(admin, [m("shop.review", { shopId, decision: "APPROVED" })]);
  assert.equal(approved.ok, true, approved.error);
  await settle();
  return { accountId, role: "owner", shopId, phone, device: `${phone}-phone` };
}

async function shopRow(shopId: string) {
  return (await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'shops' AND id = $1", [shopId]))[0].data;
}

async function pay(grant: Grant, input: Parameters<typeof startCheckout>[1], outcome: "paid" | "failed" = "paid", now?: number) {
  const started = await startCheckout(grant, input, now);
  await sandboxAct(started.id, outcome);
  await settle();
  return started;
}

describe("plans and payments", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("GST helpers: state codes, GSTIN check digit, CGST/SGST or IGST", () => {
    assert.equal(stateCode("Andhra Pradesh"), "37");
    assert.equal(stateCode("", "29ABCDE1234F1ZW"), "29");
    assert.equal(validGstin("27AAPFU0939F1ZV"), true);
    assert.equal(validGstin("27AAPFU0939F1ZX"), false);
    assert.deepEqual(splitGst(3582, "37", "37"), { cgst: 1791, sgst: 1791, igst: 0 });
    assert.deepEqual(splitGst(3583, "37", "29"), { cgst: 0, sgst: 0, igst: 3583 });
  });

  test("a shop outside the launch regions starts on Free; limits apply", async () => {
    const owner = await newShop("Chennai Idli", "Chennai", "Tamil Nadu", "9876511001");
    const sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.plan, "free");
    assert.equal((await shopRow(owner.shopId!)).plan, "FREE");
    const [offer] = await push(owner, [m("offer.add", { shopId: owner.shopId, code: "WELCOME", title: "Welcome", percent: 10, minOrder: 0 })]);
    assert.equal(offer.ok, false);
    assert.match(offer.error ?? "", /Growth and Pro/);
    const session = { account: { id: owner.accountId, role: "owner", shop_id: owner.shopId, phone: owner.phone } } as unknown as Session;
    await assert.rejects(addPerson(session, { name: "Ravi", phone: "9876511099", job: "Cashier" }), /Growth and Pro/);
  });

  test("the invoice's buyer: a typed GSTIN must be valid, a saved one that isn't is left off; the address is not repeated", async () => {
    const owner = await newShop("Hosur Snacks", "Hosur", "Tamil Nadu", "9876511020");
    await query("UPDATE vm.row SET data = jsonb_set(data, '{gstin}', '\"29ABCDE1234F1Z5\"') WHERE tbl = 'shops' AND id = $1", [owner.shopId]);
    const details = await billingDetails(owner.shopId!, owner.accountId);
    assert.equal(details.gstin, null);
    assert.equal(details.address, "1 Main Road, Hosur, Tamil Nadu", "area, city and state are not repeated");
    assert.equal((await billingDetails(owner.shopId!, owner.accountId, { gstin: "27AAPFU0939F1ZV" })).gstin, "27AAPFU0939F1ZV");
    await assert.rejects(billingDetails(owner.shopId!, owner.accountId, { gstin: "27AAPFU0939F1ZX" }), /Check the GSTIN/);
  });

  test("paying for Growth: webhook → plan, period, GST invoice; a repeated webhook changes nothing", async () => {
    const owner = await newShop("Guntur Meals", "Guntur", "Andhra Pradesh", "9876511002");
    // Founding place taken by this shop (Andhra Pradesh) — move it to Free first to test a plain purchase.
    await query("UPDATE vm.subscription SET plan = 'free', status = 'active', founding = false, founding_region = NULL, period_end = NULL WHERE shop_id = $1", [owner.shopId]);
    const q = quoteFor(await subscriptionOf(owner.shopId!), { plan: "growth", cycle: "month" }, Date.now());
    assert.deepEqual([q.kind, q.base, q.gst, q.total], ["start", 19_900, 3_582, 23_482]);
    const started = await pay(owner, { shopId: owner.shopId!, plan: "growth", cycle: "month", method: "once" });
    const sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.plan, "growth");
    assert.equal(sub.status, "active");
    assert.ok(Math.abs(new Date(sub.period_end!).getTime() - Date.now() - 30 * DAY) < 2 * DAY);
    assert.equal((await shopRow(owner.shopId!)).plan, "GROWTH");
    const [inv] = await query<Invoice>("SELECT * FROM vm.invoice WHERE billing_order_id = $1", [started.id]);
    assert.match(inv.number, /^VMT\/\d\d-\d\d\/0000\d\d$/, "test payments use the test series");
    assert.equal(inv.cgst_paise + inv.sgst_paise, 3_582, "same state: CGST + SGST");
    assert.equal(inv.igst_paise, 0);
    assert.equal(inv.total_paise, 23_482);
    // The gateway sends the same event again, and a stranger's forged one.
    const [hook] = await query<{ payload: { eventId: string } }>("SELECT payload FROM vm.webhook WHERE payload->>'id' = $1 AND kind = 'payment'", [started.id]);
    await recordWebhook("sandbox", "", [{ kind: "payment", id: started.id, status: "paid", ref: "again", amountPaise: 23_482, eventId: hook.payload.eventId }]);
    await settle();
    const count = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.invoice WHERE billing_order_id = $1", [started.id]);
    assert.equal(count[0].n, 1);
    const raw = JSON.stringify({ events: [{ kind: "payment", id: started.id, status: "paid", eventId: "forged" }] });
    await assert.rejects(receiveWebhook("sandbox", raw, new Headers({ "x-vm-timestamp": String(Math.floor(Date.now() / 1000)), "x-vm-signature": "0".repeat(64) })), /Invalid signature/);
    const ts = String(Math.floor(Date.now() / 1000));
    assert.equal(await receiveWebhook("sandbox", raw, new Headers({ "x-vm-timestamp": ts, "x-vm-signature": signSandbox(ts, raw) })), 1);
    // Offers now work.
    const [offer] = await push(owner, [m("offer.add", { shopId: owner.shopId, code: "WELCOME", title: "Welcome", percent: 10, minOrder: 0 })]);
    assert.equal(offer.ok, true, offer.error);
  });

  test("a declined payment changes nothing; a short payment is never applied", async () => {
    const owner = await newShop("Nellore Snacks", "Chennai", "Tamil Nadu", "9876511003");
    const declined = await pay(owner, { shopId: owner.shopId!, plan: "pro", cycle: "year", method: "once" }, "failed");
    const [row] = await query<{ status: string; failure: string }>("SELECT status, failure FROM vm.billing_order WHERE id = $1", [declined.id]);
    assert.equal(row.status, "failed");
    assert.equal((await subscriptionOf(owner.shopId!)).plan, "free");
    const started = await startCheckout(owner, { shopId: owner.shopId!, plan: "pro", cycle: "year", method: "once" });
    assert.equal(started.total, 588_820);
    await recordWebhook("sandbox", "", [{ kind: "payment", id: started.id, status: "paid", amountPaise: 100, eventId: `short-${started.id}` }]);
    await settle();
    assert.equal((await subscriptionOf(owner.shopId!)).plan, "free");
  });

  test("upgrade mid-period with credit; downgrade waits for the period end; cancel moves to Free", async () => {
    const owner = await newShop("Kakinada Bakes", "Chennai", "Tamil Nadu", "9876511004");
    await pay(owner, { shopId: owner.shopId!, plan: "growth", cycle: "month", method: "once" });
    const sub = await subscriptionOf(owner.shopId!);
    const halfway = new Date(sub.period_start!).getTime() + (new Date(sub.period_end!).getTime() - new Date(sub.period_start!).getTime()) / 2;
    const up = quoteFor(sub, { plan: "pro", cycle: "month" }, halfway);
    assert.equal(up.kind, "upgrade");
    assert.ok(up.credit > 9_000 && up.credit < 10_900, `credit ${up.credit}`);
    assert.equal(up.total, Math.round((49_900 - up.credit) * 1.18) + 0 || up.total);
    await pay(owner, { shopId: owner.shopId!, plan: "pro", cycle: "month", method: "once" });
    assert.equal((await subscriptionOf(owner.shopId!)).plan, "pro");
    await scheduleChange(owner, owner.shopId!, { plan: "growth" });
    assert.equal((await subscriptionOf(owner.shopId!)).next_plan, "growth");
    await cancel(owner, owner.shopId!);
    const cancelled = await subscriptionOf(owner.shopId!);
    assert.equal(cancelled.cancel_at_end, true);
    await advance(owner.shopId!, new Date(cancelled.period_end!).getTime() + 1000);
    await settle();
    const after = await subscriptionOf(owner.shopId!);
    assert.equal(after.plan, "free");
    assert.equal((await shopRow(owner.shopId!)).plan, "FREE");
  });

  test("a missed renewal: reminders, then past due with a grace period, then Free", async () => {
    const owner = await newShop("Ongole Tiffins", "Chennai", "Tamil Nadu", "9876511005");
    await pay(owner, { shopId: owner.shopId!, plan: "growth", cycle: "month", method: "once" });
    const end = new Date((await subscriptionOf(owner.shopId!)).period_end!).getTime();
    await advance(owner.shopId!, end - 2 * DAY);
    assert.deepEqual((await subscriptionOf(owner.shopId!)).reminded.sort(), ["end-3", "end-7"]);
    await advance(owner.shopId!, end + 60_000);
    const due = await subscriptionOf(owner.shopId!);
    assert.equal(due.status, "past_due");
    assert.equal(due.plan, "growth", "the plan stays during the grace period");
    // Renewing late continues from the old end date.
    const renewal = quoteFor(due, { plan: "growth", cycle: "month" }, end + DAY);
    assert.equal(renewal.kind, "renew");
    assert.equal(renewal.periodStart, end);
    await advance(owner.shopId!, end + 8 * DAY);
    assert.equal((await subscriptionOf(owner.shopId!)).plan, "free");
  });

  test("Founding 100: free Pro in a launch region, reminders, then Free; paying ahead keeps Pro at ₹299", async () => {
    const before = (await foundingLeft())["andhra-pradesh"];
    const owner = await newShop("Vijayawada Dosa", "Vijayawada", "Andhra Pradesh", "9876511006");
    const sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.founding, true);
    assert.equal(sub.status, "trialing");
    assert.equal(sub.plan, "pro");
    assert.equal((await foundingLeft())["andhra-pradesh"], before - 1);
    // The shop row says so, for the team console's counts (kept from customers like the plan).
    assert.equal((await shopRow(owner.shopId!)).founding, true);
    assert.equal(await grantFounding(owner.shopId!), false, "only once");
    const end = new Date(sub.period_end!).getTime();
    assert.equal(end, monthsLater(new Date(sub.period_start!).getTime(), 3), "Pro is free for three calendar months");
    // The free months come with an invoice of their own: the full price, then the same amount off, ₹0 to pay.
    const free = await query<Invoice>("SELECT * FROM vm.invoice WHERE shop_id = $1 AND kind = 'invoice'", [owner.shopId]);
    assert.equal(free.length, 1, "one invoice for the free months, made once");
    assert.match(free[0].number, /^VM\/\d\d-\d\d\/\d{6}$/);
    assert.deepEqual(free[0].lines.map((l) => l.amount), [149_700, -149_700]);
    assert.match(free[0].lines[0].text, /Pro plan, 3 months, .* \(SAC 998314\)/);
    assert.match(free[0].lines[1].text, /100% off/);
    assert.equal(free[0].taxable_paise, 0);
    assert.equal(free[0].cgst_paise + free[0].sgst_paise + free[0].igst_paise, 0);
    assert.equal(free[0].total_paise, 0);
    await advance(owner.shopId!, end - 29 * DAY);
    assert.deepEqual((await subscriptionOf(owner.shopId!)).reminded, ["end-30"]);
    const ahead = quoteFor(await subscriptionOf(owner.shopId!), { plan: "pro", cycle: "month" }, Date.now());
    assert.equal(ahead.periodStart, end, "the paid month starts when the free months end");
    assert.equal(ahead.base, 29_900, "Founding price");
    await pay(owner, { shopId: owner.shopId!, plan: "pro", cycle: "month", method: "once" });
    const s = await summary(owner, owner.shopId!);
    assert.equal(s.paidAhead?.plan, "pro");
    await advance(owner.shopId!, end + 1000);
    const after = await subscriptionOf(owner.shopId!);
    assert.equal(after.plan, "pro");
    assert.equal(after.status, "active");

    // A period fixed by hand in the database reaches the shop the next time its owner opens billing.
    const fixed = await newShop("Nellore Meals", "Nellore", "Andhra Pradesh", "9876511009");
    await query("UPDATE vm.subscription SET period_end = period_end - interval '10 days' WHERE shop_id = $1", [fixed.shopId]);
    await summary(fixed, fixed.shopId!);
    assert.equal((await shopRow(fixed.shopId!)).planEnds, new Date((await subscriptionOf(fixed.shopId!)).period_end!).getTime());

    const other = await newShop("Vizag Curry", "Visakhapatnam", "Andhra Pradesh", "9876511007");
    const otherEnd = new Date((await subscriptionOf(other.shopId!)).period_end!).getTime();
    await advance(other.shopId!, otherEnd + 1000);
    assert.equal((await subscriptionOf(other.shopId!)).plan, "free", "do nothing and the shop moves to Free");
  });

  test("Founding 100 starts the day a business registers: the free months and the ₹0 invoice come before approval", async () => {
    const accountId = "a_9876511030";
    const phone = "9876511030";
    await query("INSERT INTO vm.account (id, phone, name, role) VALUES ($1, $2, 'Ongole Tiffins', 'customer') ON CONFLICT DO NOTHING", [accountId, phone]);
    const customer: Grant = { accountId, role: "customer", shopId: null, phone, device: `${phone}-phone` };
    const register = m("shop.register", { name: "Ongole Tiffins", local: "", script: "te", kind: "tiffin", area: "Main Road", city: "Ongole", state: "Andhra Pradesh", phone, owner: "Ongole Tiffins", legalName: "Ongole Tiffins", address: "1 Main Road", gstin: "", fssai: "12345678901234", upi: `${phone}@okaxis`, plan: "PRO", geo: { lat: 15.5, lng: 80.05 } });
    const [made] = await push(customer, [register]);
    assert.equal(made.ok, true, made.error);
    const shopId = `s_${register.id}`;
    await settle();
    const registeredAt = Number((await shopRow(shopId)).createdAt);
    const sub = await subscriptionOf(shopId);
    assert.equal((await shopRow(shopId)).status, "PENDING", "still waiting for the team");
    assert.equal(sub.founding, true, "the place is given on registering");
    assert.equal(sub.status, "trialing");
    assert.equal(new Date(sub.period_start!).getTime(), registeredAt, "the free months start the day the business registered");
    assert.equal(new Date(sub.period_end!).getTime(), monthsLater(registeredAt, 3));
    const free = await query<Invoice>("SELECT * FROM vm.invoice WHERE shop_id = $1", [shopId]);
    assert.equal(free.length, 1, "the ₹0 invoice is made on registering");
    assert.deepEqual(free[0].lines.map((l) => l.amount), [149_700, -149_700]);
    assert.equal(free[0].total_paise, 0);
    const [approved] = await push(admin, [m("shop.review", { shopId, decision: "APPROVED" })]);
    assert.equal(approved.ok, true, approved.error);
    await settle();
    const later = await subscriptionOf(shopId);
    assert.equal(new Date(later.period_start!).getTime(), registeredAt, "approval does not restart the free months");
    assert.equal((await query("SELECT 1 FROM vm.invoice WHERE shop_id = $1", [shopId])).length, 1, "and makes no second invoice");
  });

  test("Founding 100 is one place per owner's number: their next business in a launch region doesn't take another", async () => {
    const owner = await newShop("Kakinada Kitchen", "Kakinada", "Andhra Pradesh", "9876511032");
    assert.equal((await subscriptionOf(owner.shopId!)).founding, true);
    const left = (await foundingLeft())["andhra-pradesh"];
    const second = m("shop.register", { name: "Kakinada Sweets", local: "", script: "te", kind: "bakery", area: "Main Road", city: "Kakinada", state: "Andhra Pradesh", phone: owner.phone, owner: "Kakinada Kitchen", legalName: "Kakinada Sweets", address: "2 Main Road", gstin: "", fssai: "12345678901234", upi: `${owner.phone}@okaxis`, plan: "FREE", geo: { lat: 16.98, lng: 82.24 } });
    const [made] = await push(owner, [second]);
    assert.equal(made.ok, true, made.error);
    await settle();
    const sub = await subscriptionOf(`s_${second.id}`);
    assert.equal(sub.founding, false);
    assert.equal(sub.plan, "free");
    assert.equal((await foundingLeft())["andhra-pradesh"], left, "the place stays for another number");
  });

  test("a Founding business in its free months that has no ₹0 invoice gets it once, the next time its plan is synced", async () => {
    const owner = await newShop("Eluru Idli", "Eluru", "Andhra Pradesh", "9876511033");
    const sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.status, "trialing");
    await query("DELETE FROM vm.invoice WHERE shop_id = $1", [owner.shopId]);
    await syncShop(owner.shopId!);
    await syncShop(owner.shopId!);
    const free = await query<Invoice>("SELECT * FROM vm.invoice WHERE shop_id = $1", [owner.shopId]);
    assert.equal(free.length, 1, "made once");
    assert.deepEqual(free[0].lines.map((l) => l.amount), [149_700, -149_700]);
    assert.equal(free[0].total_paise, 0);
    assert.ok(free[0].lines[0].text.includes(longDate(new Date(sub.period_start!).getTime())), "dated from the start of the free months");
  });

  test("a paid month waiting after the free months starts when they end, even if they end sooner than when it was paid", async () => {
    const owner = await newShop("Tenali Bhojanam", "Tenali", "Andhra Pradesh", "9876511031");
    const sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.status, "trialing");
    await pay(owner, { shopId: owner.shopId!, plan: "pro", cycle: "month", method: "once" });
    // The free months are cut short after the month ahead was paid for.
    await query("UPDATE vm.subscription SET period_end = period_end - interval '20 days' WHERE shop_id = $1", [owner.shopId]);
    const end = new Date((await subscriptionOf(owner.shopId!)).period_end!).getTime();
    await advance(owner.shopId!, end + 1000);
    const after = await subscriptionOf(owner.shopId!);
    assert.equal(after.plan, "pro", "the paid month is not lost");
    assert.equal(after.status, "active");
    assert.equal(new Date(after.period_start!).getTime(), end, "it starts where the free months ended");
    assert.equal(new Date(after.period_end!).getTime(), monthsLater(end, 1));
    const [order] = await query<{ period_start: Date }>("SELECT period_start FROM vm.billing_order WHERE shop_id = $1 AND status = 'paid'", [owner.shopId]);
    assert.equal(new Date(order.period_start).getTime(), end, "the order's own dates follow");
  });

  test("UPI AutoPay: the charge raised before the end renews the plan; a declined charge leaves it past due", async () => {
    const owner = await newShop("Tirupati Sweets", "Chennai", "Tamil Nadu", "9876511008");
    await pay(owner, { shopId: owner.shopId!, plan: "growth", cycle: "month", method: "autopay" });
    let sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.renewal, "autopay");
    assert.equal(sub.mandate_status, "active");
    const end = new Date(sub.period_end!).getTime();
    await advance(owner.shopId!, end - 20 * 3_600_000);
    sub = await subscriptionOf(owner.shopId!);
    assert.ok(sub.reminded.some((k) => k.startsWith("notice@")), "pre-debit notice sent");
    await advance(owner.shopId!, end + DAY);
    await settle();
    // (The test's clock is ahead of the database's: the next check starts the paid month.)
    await advance(owner.shopId!, end + DAY + 1000);
    sub = await subscriptionOf(owner.shopId!);
    assert.equal(sub.status, "active");
    assert.equal(new Date(sub.period_start!).getTime(), end, "the next month starts where the last one ended");
    const invoices = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.invoice WHERE shop_id = $1", [owner.shopId]);
    assert.equal(invoices[0].n, 2);

    const failing = await newShop("Kurnool Kitchen", "Chennai", "Tamil Nadu", "9876511009");
    const started = await startCheckout(failing, { shopId: failing.shopId!, plan: "growth", cycle: "month", method: "autopay" });
    await sandboxAct(started.id, "paid", { failRenewals: true });
    await settle();
    const fEnd = new Date((await subscriptionOf(failing.shopId!)).period_end!).getTime();
    await advance(failing.shopId!, fEnd - 20 * 3_600_000);
    await advance(failing.shopId!, fEnd + DAY);
    await settle();
    await advance(failing.shopId!, fEnd + DAY + 1000);
    const f = await subscriptionOf(failing.shopId!);
    assert.equal(f.status, "past_due");
    assert.equal(f.plan, "growth");
  });

  test("UPI AutoPay is raised three days before the end, for the day it ends; a change, a payment by hand or a stop calls it off", async () => {
    const HOUR = 3_600_000;
    const owner = await newShop("Nellore Biryani", "Chennai", "Tamil Nadu", "9876511050");
    const shopId = owner.shopId!;
    const raised = (id = shopId) => query<{ id: string; status: string; plan: string; total_paise: number }>("SELECT id, status, plan, total_paise FROM vm.billing_order WHERE shop_id = $1 AND kind = 'renew' AND method = 'autopay' ORDER BY created_at", [id]);
    const charge = async (id: string) => (await query<{ status: string; detail: Record<string, unknown> }>("SELECT status, detail FROM vm.sandbox_session WHERE id = $1", [`charge:${id}`]))[0];
    await pay(owner, { shopId, plan: "pro", cycle: "month", method: "autopay" });
    const end = new Date((await subscriptionOf(shopId)).period_end!).getTime();

    await advance(shopId, end - 4 * DAY);
    assert.equal((await raised()).length, 0, "nothing is raised four days ahead");
    await advance(shopId, end - 3 * DAY + HOUR);
    let r = await raised();
    assert.equal(r.length, 1);
    assert.equal(r[0].status, "created");
    assert.equal(Number((await charge(r[0].id)).detail.scheduleAt), end, "the bank takes it on the day the plan ends");
    assert.ok((await subscriptionOf(shopId)).reminded.some((k) => k.startsWith("notice@")), "the owner is told when it is raised");
    await advance(shopId, end - 3 * DAY + 2 * HOUR);
    assert.equal((await raised()).length, 1, "one charge at a time");

    // Moving down to Growth calls the Pro charge off; the next look raises Growth's.
    await scheduleChange(owner, shopId, { plan: "growth" });
    r = await raised();
    assert.equal(r[0].status, "cancelled");
    assert.equal((await charge(r[0].id)).status, "cancelled");
    await advance(shopId, end - 3 * DAY + 3 * HOUR);
    r = await raised();
    assert.equal(r.length, 2);
    assert.equal(r[1].plan, "growth");
    assert.ok(r[1].total_paise < r[0].total_paise);

    // At the end, a charge on its way keeps the plan as it is rather than past due.
    await advance(shopId, end + HOUR);
    assert.equal((await subscriptionOf(shopId)).status, "active");
    await settle();
    await advance(shopId, end + 2 * HOUR);
    let sub = await subscriptionOf(shopId);
    assert.equal(sub.plan, "growth");
    assert.equal(sub.status, "active");
    assert.equal(new Date(sub.period_start!).getTime(), end);

    // Paying the next period by hand calls the raised charge off, so it is never paid twice.
    const end2 = new Date(sub.period_end!).getTime();
    await advance(shopId, end2 - 2 * DAY);
    r = await raised();
    assert.equal(r.length, 3);
    assert.equal(r[2].status, "created");
    assert.ok(Number((await charge(r[2].id)).detail.scheduleAt) >= end2, "never sooner than two days after it is raised");
    await pay(owner, { shopId, plan: "growth", cycle: "month", method: "once" }, "paid", end2 - 2 * DAY + HOUR);
    r = await raised();
    assert.equal(r[2].status, "cancelled");
    assert.equal((await charge(r[2].id)).status, "cancelled");
    await advance(shopId, end2 - DAY);
    assert.equal((await raised()).length, 3, "the period paid by hand is not raised again");

    // Stopping AutoPay after a charge is raised calls it off, and nothing is taken.
    const other = await newShop("Ongole Tiffins", "Chennai", "Tamil Nadu", "9876511051");
    await pay(other, { shopId: other.shopId!, plan: "growth", cycle: "month", method: "autopay" });
    const oEnd = new Date((await subscriptionOf(other.shopId!)).period_end!).getTime();
    await advance(other.shopId!, oEnd - 2 * DAY);
    const [o] = await raised(other.shopId!);
    assert.equal(o.status, "created");
    await stopAutopay(other, other.shopId!);
    await settle();
    assert.equal((await raised(other.shopId!))[0].status, "cancelled");
    assert.equal((await charge(o.id)).status, "cancelled");
    sub = await subscriptionOf(other.shopId!);
    assert.equal(sub.renewal, "once");
    await advance(other.shopId!, oEnd - DAY);
    assert.equal((await raised(other.shopId!)).length, 1, "nothing more is raised once AutoPay is off");
  });

  test("Order fee top-ups paid online: the balance grows once, with a GST invoice, and paused orders start again; a decline adds nothing", async () => {
    const owner = await newShop("Guntur Mess", "Chennai", "Tamil Nadu", "9876511052");
    const shopId = owner.shopId!;
    await feeSummary(owner, shopId);
    // Used up: online orders pause.
    await query("UPDATE vm.fee_account SET balance_paise = 0 WHERE shop_id = $1", [shopId]);
    assert.equal((await syncOrderFees(shopId, null)).paused, true);

    await assert.rejects(startTopup(owner, { shopId, amountPaise: 5_000 }), /smallest top-up/);
    const staff: Grant = { ...owner, role: "staff", accountId: "a_staff_guntur" };
    await assert.rejects(startTopup(staff, { shopId, amountPaise: 60_000 }), /Only the owner/);
    const started = await startTopup(owner, { shopId, amountPaise: 60_000 });
    assert.match(started.id, /^ft_[a-f0-9]{16}$/);
    assert.ok(started.url.endsWith(`/pay/${started.id}`));
    await sandboxAct(started.id, "paid");
    await settle();
    let fees = await feeSummary(owner, shopId);
    assert.equal(fees.balance, 60_000);
    assert.equal(fees.paused, false, "online orders start again");
    assert.equal(fees.entries[0].kind, "topup");
    const top = (await topupOf(started.id))!;
    assert.equal(top.status, "paid");
    const [inv] = await query<{ number: string; total_paise: number }>("SELECT number, total_paise FROM vm.invoice WHERE id = $1", [top.invoice_id]);
    assert.match(inv.number, /^VMFT\//, "test payments keep their own invoice series");
    assert.equal(inv.total_paise, 60_000);
    assert.equal((await shopRow(shopId)).fees && ((await shopRow(shopId)).fees as { balance: number }).balance, 60_000, "the shop row moves live");

    // The same webhook again, or a wrong amount, changes nothing.
    await onTopupPayment(started.id, "paid", "SBX1", 60_000);
    const wrong = await startTopup(owner, { shopId, amountPaise: 30_000 });
    await onTopupPayment(wrong.id, "paid", "SBX2", 100);
    assert.equal((await topupOf(wrong.id))!.status, "failed");
    const declined = await startTopup(owner, { shopId, amountPaise: 30_000 });
    await sandboxAct(declined.id, "failed");
    await settle();
    assert.equal((await topupOf(declined.id))!.status, "failed");
    fees = await feeSummary(owner, shopId);
    assert.equal(fees.balance, 60_000);
    assert.equal(fees.entries.filter((e) => e.kind === "topup").length, 1);
  });

  test("Own Cashfree keys on any plan: a customer pays online, a cancel refunds it", async () => {
    const owner = await newShop("Rajahmundry Rolls", "Chennai", "Tamil Nadu", "9876511010");
    // No plan bought: keys work on every plan. Only the owner adds them, and the gateway must accept them.
    const staff: Grant = { ...owner, role: "staff", accountId: "a_staff_rolls" };
    await assert.rejects(connectKeys(staff, owner.shopId!, { appId: "TEST1234567890", secret: "cfsk_ma_test_rolls_secret" }), /Only the owner/);
    await assert.rejects(connectKeys(owner, owner.shopId!, { appId: "LIVE1234567890", secret: "cfsk_ma_prod_rolls_secret" }), /didn't accept/);
    await assert.rejects(connectKeys(owner, owner.shopId!, { appId: "TEST 12", secret: "x" }), /App ID/);
    assert.equal((await gatewayAccount(owner, owner.shopId!)).status, "none");
    const saved = await connectKeys(owner, owner.shopId!, { appId: " TEST1234567890 ", secret: "cfsk_ma_test_rolls_secret" });
    assert.equal(saved.status, "active");
    assert.equal(saved.mode, "sandbox");
    assert.equal(saved.appId, "TEST••••7890", "the App ID is shown masked");
    assert.equal(saved.autoConfirm, true);
    assert.match(saved.site, /^https?:\/\//);
    const [sealed] = await query<{ secret_sealed: string; app_id: string }>("SELECT secret_sealed, app_id FROM vm.gateway_account WHERE shop_id = $1", [owner.shopId]);
    assert.ok(!sealed.secret_sealed.includes("rolls_secret"), "the secret key is stored sealed");
    assert.ok(!sealed.app_id.includes("1234567890"), "the App ID is stored sealed too");
    await settle();
    assert.equal((await shopRow(owner.shopId!)).autoConfirm, true);
    // A customer's order.
    const shop = owner.shopId!;
    const [cat] = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'categories' AND shop_id = $1 LIMIT 1", [shop]);
    const categoryId = cat?.id;
    assert.ok(categoryId, "a menu section exists");
    const item = m("item.add", { shopId: shop, categoryId, name: "Paneer roll", price: 12_000, food: "VEG" });
    assert.equal((await push(owner, [item]))[0].ok, true);
    await push(owner, [m("shop.open", { shopId: shop, open: true })]);
    const ramesh: Grant = { accountId: "a_ramesh", role: "customer", shopId: null, phone: "9000001001", device: "ramesh-phone" };
    const [itemRow] = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'items' AND shop_id = $1 LIMIT 1", [shop]);
    const place = m("order.place", { shopId: shop, lines: [{ itemId: itemRow.id, qty: 2 }], type: "PICKUP", customer: { name: "Ramesh Kumar", phone: "9000001001", updates: true, offers: false }, method: "ONLINE" });
    const [placed] = await push(ramesh, [place]);
    assert.equal(placed.ok, true, placed.error);
    const [order] = await query<{ id: string; data: { total: number } }>("SELECT id, data FROM vm.row WHERE tbl = 'orders' AND shop_id = $1 ORDER BY id DESC LIMIT 1", [shop]);
    const started = await startOrderPayment(ramesh, { orderId: order.id });
    await sandboxAct(started.id, "paid");
    await settle();
    const paid = (await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'orders' AND id = $1", [order.id]))[0].data;
    assert.equal(paid.pay, "COMPLETED");
    assert.equal(paid.method, "ONLINE");
    const [cancelled] = await push(owner, [m("order.cancel", { orderId: order.id, reason: "Out of paneer" })]);
    assert.equal(cancelled.ok, true, cancelled.error);
    await settle();
    await settle();
    const refunded = (await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'orders' AND id = $1", [order.id]))[0].data;
    assert.equal(refunded.pay, "REFUNDED");
    // The money itself went back through the gateway, once.
    const payments = await query<{ status: string; refund_ref: string | null }>("SELECT status, refund_ref FROM vm.order_payment WHERE order_id = $1", [order.id]);
    assert.deepEqual(payments.map((x) => x.status), ["refunded"]);
    const [refundPayment] = await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'payments' AND data->>'orderId' = $1", [order.id]);
    assert.equal(refundPayment.data.status, "REFUNDED");

    // A shop's own Cashfree webhook is checked with that shop's secret and may only speak about its own payments.
    const [op] = await query<{ id: string }>("SELECT id FROM vm.order_payment WHERE order_id = $1", [order.id]);
    const cashfreeHook = (orderId: string, secret: string) => {
      const raw = JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: orderId }, payment: { cf_payment_id: `cf${Date.now()}`, payment_status: "SUCCESS", payment_amount: 240 } } });
      const timestamp = String(Date.now());
      const signature = createHmac("sha256", secret).update(timestamp + raw).digest("base64");
      return { raw, headers: new Headers({ "x-webhook-timestamp": timestamp, "x-webhook-signature": signature }) };
    };
    const own = cashfreeHook(op.id, "cfsk_ma_test_rolls_secret");
    assert.equal(await receiveWebhook("cashfree", own.raw, own.headers, shop), 1);
    const forged = cashfreeHook(op.id, "someone-elses-secret");
    await assert.rejects(receiveWebhook("cashfree", forged.raw, forged.headers, shop), /Invalid signature/);
    const other = await newShop("Kakinada Kaja", "Chennai", "Tamil Nadu", "9876511012");
    await connectKeys(other, other.shopId!, { appId: "TEST0000000001", secret: "cfsk_ma_test_kaja_secret" });
    const crossShop = cashfreeHook(op.id, "cfsk_ma_test_kaja_secret");
    assert.equal(await receiveWebhook("cashfree", crossShop.raw, crossShop.headers, other.shopId!), 0, "another shop's key can't mark this shop's payment");
    // Our own account's webhook never carries a shop's payment.
    process.env.CASHFREE_APP_ID = "OUR0000000001";
    process.env.CASHFREE_SECRET_KEY = "our-own-secret";
    const platform = cashfreeHook(op.id, "our-own-secret");
    assert.equal(await receiveWebhook("cashfree", platform.raw, platform.headers), 0);
    delete process.env.CASHFREE_APP_ID;
    delete process.env.CASHFREE_SECRET_KEY;

    // Removing the keys wipes the secret and turns online payments off.
    const off = await disconnect(owner, shop);
    assert.equal(off.status, "none");
    assert.equal(off.autoConfirm, false);
    const [wiped] = await query<{ secret_sealed: string | null; app_id: string | null }>("SELECT secret_sealed, app_id FROM vm.gateway_account WHERE shop_id = $1", [shop]);
    assert.equal(wiped.secret_sealed, null);
    assert.equal(wiped.app_id, null);
    await settle();
    assert.equal((await shopRow(shop)).autoConfirm, false);
  });

  test("a missed webhook: a later look settles it, a success after a failed try counts, an unreachable gateway is retried", async () => {
    const owner = await newShop("Tuni Tiffins", "Chennai", "Tamil Nadu", "9876511014");
    const shop = owner.shopId!;
    await connectKeys(owner, shop, { appId: "TEST1234567891", secret: "cfsk_ma_test_tuni_secret" });
    const [cat] = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'categories' AND shop_id = $1 LIMIT 1", [shop]);
    await push(owner, [m("item.add", { shopId: shop, categoryId: cat.id, name: "Pesarattu", price: 9_000, food: "VEG" }), m("shop.open", { shopId: shop, open: true })]);
    const [item] = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'items' AND shop_id = $1 LIMIT 1", [shop]);
    const latha: Grant = { accountId: "a_latha", role: "customer", shopId: null, phone: "9000001002", device: "latha-phone" };
    const order = async () => {
      const [placed] = await push(latha, [m("order.place", { shopId: shop, lines: [{ itemId: item.id, qty: 1 }], type: "PICKUP", customer: { name: "Latha", phone: "9000001002", updates: true, offers: false }, method: "ONLINE" })]);
      assert.equal(placed.ok, true, placed.error);
      const [o] = await query<{ id: string }>("SELECT id FROM vm.row WHERE tbl = 'orders' AND shop_id = $1 ORDER BY id DESC LIMIT 1", [shop]);
      return { id: o.id, payment: (await startOrderPayment(latha, { orderId: o.id })).id };
    };
    const payOf = async (orderId: string) => (await query<{ data: Record<string, unknown> }>("SELECT data FROM vm.row WHERE tbl = 'orders' AND id = $1", [orderId]))[0].data.pay;
    const statusOf = async (id: string) => (await query<{ status: string }>("SELECT status FROM vm.order_payment WHERE id = $1", [id]))[0].status;

    // The customer's first try fails, the second on the same checkout succeeds.
    const first = await order();
    await onOrderPayment(first.payment, "failed");
    assert.equal(await statusOf(first.payment), "failed");
    await onOrderPayment(first.payment, "paid", "cf_retry", 9_000);
    await settle();
    assert.equal(await statusOf(first.payment), "paid");
    assert.equal(await payOf(first.id), "COMPLETED");

    // No webhook came and Cashfree can't be reached: nothing is marked expired, the job is retried.
    const second = await order();
    await query("UPDATE vm.order_payment SET provider = 'cashfree', expires_at = now() - interval '31 minutes' WHERE id = $1", [second.payment]);
    const realFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () => {
        throw new TypeError("fetch failed");
      }) as typeof fetch;
      await assert.rejects(checkOrderJob({ orderPaymentId: second.payment }), /fetch failed/);
      assert.equal(await statusOf(second.payment), "created");
      // On the retry Cashfree answers: it was paid.
      const answers = [{ order_status: "PAID", order_amount: 90 }, [{ cf_payment_id: 77, payment_status: "SUCCESS", payment_amount: 90 }]];
      globalThis.fetch = (async () => new Response(JSON.stringify(answers.shift()), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
      await checkOrderJob({ orderPaymentId: second.payment });
      await settle();
      assert.equal(await statusOf(second.payment), "paid");
      assert.equal(await payOf(second.id), "COMPLETED");

      // A refund still in progress at the last look: the owner is told to follow it up with Cashfree.
      await query("UPDATE vm.order_payment SET status = 'refunding', refund_ref = 'rf_slow' WHERE id = $1", [second.payment]);
      globalThis.fetch = (async () => new Response(JSON.stringify({ refund_status: "PENDING" }), { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch;
      await refundCheckJob({ orderPaymentId: second.payment, tries: 11 });
    } finally {
      globalThis.fetch = realFetch;
    }
    const [notice] = await query<{ title: string }>("SELECT payload->>'title' AS title FROM vm.job WHERE kind = 'billing.notify' AND payload->>'shopId' = $1 AND payload->>'title' LIKE '%still in progress' LIMIT 1", [shop]);
    assert.ok(notice, "the owner is told the refund is still in progress");
  });

  test("coupons: a percentage off the first paid period, free days from Free, once per business, counted live", async () => {
    const teamMade = await push(admin, [
      m("coupon.add", { code: "GROW20", kind: "percent", value: 20, plan: "growth", limit: 1, ends: null }),
      m("coupon.add", { code: "PROWEEK", kind: "days", value: 7, plan: "pro", limit: null, ends: null }),
      m("coupon.add", { code: "PRO10", kind: "percent", value: 10, plan: "pro", limit: null, ends: null })
    ]);
    assert.ok(teamMade.every((r) => r.ok), teamMade.map((r) => r.error).join());
    const owner = await newShop("Coupon Meals", "Chennai", "Tamil Nadu", "9876511040");
    const other = await newShop("Second Meals", "Chennai", "Tamil Nadu", "9876511041");
    const coupon = await couponFor(owner.shopId!, "grow20");
    const q = quoteFor(await subscriptionOf(owner.shopId!), { plan: "growth", cycle: "month", coupon }, Date.now());
    assert.deepEqual([q.discount, q.taxable, q.gst, q.total, q.coupon], [3_980, 15_920, 2_866, 18_786, "GROW20"]);
    assert.equal(q.lines.at(-1)?.text, "Code GROW20, 20% off the first month");
    await assert.rejects(couponFor(owner.shopId!, "PRO10", "growth"), /is for Pro/);

    const started = await pay(owner, { shopId: owner.shopId!, plan: "growth", cycle: "month", method: "once", coupon: "grow20" });
    assert.equal(started.total, 18_786);
    assert.equal((await subscriptionOf(owner.shopId!)).plan, "growth");
    const [inv] = await query<Invoice>("SELECT * FROM vm.invoice WHERE billing_order_id = $1", [started.id]);
    assert.deepEqual([inv.taxable_paise, inv.total_paise], [15_920, 18_786], "the invoice takes the discount off the taxable value");
    const [row] = await query<{ used: number }>("SELECT (data->>'used')::int AS used FROM vm.row WHERE tbl = 'coupons' AND id = 'GROW20'");
    assert.equal(row.used, 1, "the team sees the use on the code");
    await assert.rejects(couponFor(owner.shopId!, "GROW20"), /already used/);
    await assert.rejects(couponFor(other.shopId!, "GROW20"), /used up/);

    // Free days start Pro now, from Free only.
    await assert.rejects(redeemCoupon(owner, owner.shopId!, "PROWEEK"), /when your Growth plan ends/);
    await query("UPDATE vm.subscription SET plan = 'free', status = 'active', founding = false, period_end = NULL WHERE shop_id = $1", [other.shopId]);
    const days = await redeemCoupon(other, other.shopId!, "proweek");
    assert.equal(days.kind, "days");
    const sub = await subscriptionOf(other.shopId!);
    assert.deepEqual([sub.plan, sub.status], ["pro", "trialing"]);
    assert.ok(Math.abs(new Date(sub.period_end!).getTime() - Date.now() - 7 * DAY) < 60_000);
    assert.equal((await shopRow(other.shopId!)).plan, "PRO");
    await assert.rejects(redeemCoupon(owner, other.shopId!, "PROWEEK"), (e: Error) => e.message.length > 0, "only the shop's own people use its codes");

    // A wrong code counts towards a daily limit, so codes can't be guessed.
    await assert.rejects(couponFor(other.shopId!, "NOSUCHCODE"), /isn't a working code/);
    for (let i = 0; i < 9; i++) await couponFor(other.shopId!, `WRONG${i}A`).catch(() => undefined);
    await assert.rejects(couponFor(other.shopId!, "PRO10"), (e: { status?: number }) => e.status === 429);
  });

  test("invoices carry the buyer, lines and totals", async () => {
    const [last] = await query<{ id: string }>("SELECT id FROM vm.invoice ORDER BY issued_at DESC LIMIT 1");
    const inv = await invoice(last.id);
    assert.ok(inv);
    assert.ok(inv!.lines.length >= 1);
    assert.equal(inv!.taxable_paise + inv!.cgst_paise + inv!.sgst_paise + inv!.igst_paise, inv!.total_paise);
  });
});
