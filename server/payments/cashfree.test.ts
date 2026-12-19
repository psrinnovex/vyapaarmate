/**
 * What we send to Cashfree for plans and UPI AutoPay, and how its answers and webhooks read back,
 * checked against the request and response models in Cashfree's own SDK (cashfree-pg). No request
 * leaves the machine: fetch is replaced for each test.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { cashfree } from "./cashfree";

type Sent = { url: string; method: string; body: Record<string, unknown> | null; headers: Record<string, string> };
let sent: Sent[] = [];
const realFetch = globalThis.fetch;

/** Answers each call with the next reply, in order. */
function reply(...answers: { status?: number; body: unknown }[]) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null, headers: init.headers as Record<string, string> });
    const next = answers.shift() ?? { body: {} };
    return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
  }) as typeof fetch;
}

const payer = { id: "a_1", name: "Tirupati Sweets", phone: "+91 98765 11008", email: "owner@example.com" };

describe("Cashfree for VyapaarMate plans", () => {
  beforeEach(() => {
    sent = [];
    process.env.CASHFREE_APP_ID = "TEST_APP";
    process.env.CASHFREE_SECRET_KEY = "cfsk_test_secret";
    process.env.CASHFREE_ENV = "sandbox";
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("the AutoPay mandate is on demand and UPI only, and its first debit is the first period", async () => {
    reply({ body: { subscription_session_id: "sub_session_1", cf_subscription_id: "123" } });
    const result = await cashfree.mandate({ id: "bo_first", firstPaise: 23_482, recurringPaise: 23_482, maxPaise: 46_964, cycle: "month", note: "VyapaarMate Growth, 1 month", payer, returnUrl: "https://www.vyapaarmate.com/pay/bo_first/done", expiresAt: new Date() });
    assert.equal(sent[0].url, "https://sandbox.cashfree.com/pg/subscriptions");
    const body = sent[0].body!;
    const plan = body.plan_details as Record<string, unknown>;
    // PERIODIC would make Cashfree debit on its own schedule as well as our renewal charge.
    assert.equal(plan.plan_type, "ON_DEMAND");
    assert.equal(plan.plan_max_amount, 469.64);
    assert.equal(plan.plan_amount, undefined);
    assert.equal(plan.plan_interval_type, undefined);
    const auth = body.authorization_details as Record<string, unknown>;
    // eNACH always authorises 0, which would start a paid period for nothing.
    assert.deepEqual(auth.payment_methods, ["upi"]);
    assert.equal(auth.authorization_amount, 234.82);
    assert.equal(auth.authorization_amount_refund, false);
    assert.equal((body.customer_details as Record<string, unknown>).customer_phone, "9876511008");
    assert.equal(result.launch.kind, "cashfree");
  });

  test("a renewal charge carries the day the bank takes it, in India's date", async () => {
    reply({ body: { cf_payment_id: "9", payment_status: "INITIALIZED" } });
    // 20:00 UTC on 21 December is 01:30 on 22 December in India.
    await cashfree.charge({ mandateRef: "bo_first", id: "bo_renew", amountPaise: 23_482, note: "VyapaarMate Growth", scheduleAt: new Date("2026-12-21T20:00:00Z") });
    assert.equal(sent[0].url, "https://sandbox.cashfree.com/pg/subscriptions/pay");
    const body = sent[0].body!;
    assert.equal(body.subscription_id, "bo_first");
    assert.equal(body.payment_id, "bo_renew");
    assert.equal(body.payment_type, "CHARGE");
    assert.equal(body.payment_amount, 234.82);
    assert.equal(String(body.payment_schedule_date).slice(0, 10), "2026-12-22");
    assert.equal(sent[0].headers["x-idempotency-key"], "bo_renew");
  });

  test("a raised charge can be called off", async () => {
    reply({ body: {} });
    await cashfree.cancelCharge("bo_renew", "bo_first");
    assert.equal(sent[0].url, "https://sandbox.cashfree.com/pg/subscriptions/bo_first/payments/bo_renew/manage");
    assert.deepEqual(sent[0].body, { subscription_id: "bo_first", payment_id: "bo_renew", action: "CANCEL" });
  });

  test("a mandate's first payment is found on the subscription when no order has its id", async () => {
    reply({ status: 404, body: { message: "order not found" } }, { body: { subscription_id: "bo_first", subscription_status: "ACTIVE", authorisation_details: { authorization_amount: 234.82, authorization_status: "ACTIVE", payment_id: "auth_1" } } });
    const seen = await cashfree.status("bo_first");
    assert.equal(sent[1].url, "https://sandbox.cashfree.com/pg/subscriptions/bo_first");
    assert.deepEqual(seen, { status: "paid", paymentRef: "auth_1", amountPaise: 23_482 });

    sent = [];
    reply({ status: 404, body: {} }, { body: { subscription_id: "bo_late", subscription_status: "LINK_EXPIRED" } });
    assert.equal((await cashfree.status("bo_late")).status, "expired");
  });

  test("subscription webhooks: the first debit pays the plan order, renewals pay theirs, a pre-debit notice changes nothing", () => {
    const auth = cashfree.events({
      type: "SUBSCRIPTION_AUTH_STATUS",
      event_time: "2026-12-19T10:00:00+05:30",
      data: { subscription_id: "bo_first", cf_subscription_id: "123", payment_id: "auth_1", cf_payment_id: "555", payment_status: "SUCCESS", payment_amount: 234.82, payment_type: "AUTH", authorization_details: { authorization_status: "ACTIVE", authorization_amount: 234.82 } }
    });
    assert.deepEqual(
      auth.map((e) => [e.kind, e.id, e.status, e.amountPaise]),
      [["payment", "bo_first", "paid", 23_482]]
    );

    const renewal = cashfree.events({ type: "SUBSCRIPTION_PAYMENT_SUCCESS", data: { subscription_id: "bo_first", payment_id: "bo_renew", cf_payment_id: "777", payment_status: "SUCCESS", payment_amount: 234.82, payment_type: "CHARGE" } });
    assert.deepEqual(
      renewal.map((e) => [e.kind, e.id, e.status, e.amountPaise]),
      [["charge", "bo_renew", "paid", 23_482]]
    );

    const failed = cashfree.events({ type: "SUBSCRIPTION_PAYMENT_FAILED", data: { subscription_id: "bo_first", payment_id: "bo_renew", cf_payment_id: "778", payment_status: "FAILED", payment_amount: 234.82, payment_type: "CHARGE" } });
    assert.equal(failed[0].status, "failed");

    const notice = cashfree.events({ type: "SUBSCRIPTION_PAYMENT_NOTIFICATION_INITIATED", data: { subscription_id: "bo_first", payment_id: "bo_renew", payment_status: "PENDING", payment_type: "CHARGE" } });
    assert.ok(notice.every((e) => e.status === "pending"));

    const stopped = cashfree.events({ type: "SUBSCRIPTION_STATUS_CHANGED", event_time: "t1", data: { subscription_details: { subscription_id: "bo_first", subscription_status: "CUSTOMER_CANCELLED" } } });
    assert.deepEqual(
      stopped.map((e) => [e.kind, e.id, e.status]),
      [["mandate", "bo_first", "cancelled"]]
    );
  });
});
