/**
 * The team console's Settings and Payments reads, against a local Postgres. Run with:
 *   VM_DATABASE_URL=postgres://...@localhost:5432/vyapaarmate node --import tsx --test server/admin/console.test.ts
 * Skipped when no local database is set. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool } from "../db";
import { HttpError } from "../http";
import type { Grant } from "../sync/visibility";
import { gatewayEvents } from "./payments";
import { consoleSettings } from "./settings";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);

const admin: Grant = { accountId: "a_admin", role: "admin", shopId: null, phone: null, device: "admin-web", name: "Priya (Admin)", job: null };
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-phone-1" };
const refused = (status: number) => (e: unknown) => e instanceof HttpError && e.status === status;

describe("The team console's settings and payments", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("settings say what is set up, never a key", async () => {
    const saved = { ...process.env };
    try {
      Object.assign(process.env, { VM_PAYMENT_PROVIDER: "cashfree", CASHFREE_ENV: "production", CASHFREE_APP_ID: "app-id-secret-1", CASHFREE_SECRET_KEY: "cf-secret-2", VM_MSG_DRIVER: "log", NEXT_PUBLIC_APP_URL: "https://www.vyapaarmate.com" });
      const s = await consoleSettings(admin);
      assert.deepEqual(s.plans, { gateway: "cashfree", live: true, keys: true, webhook: "https://www.vyapaarmate.com/api/v2/webhooks/cashfree", lastWebhook: null });
      assert.equal(s.whatsapp, false);
      const text = JSON.stringify(s);
      assert.ok(!text.includes("app-id-secret-1") && !text.includes("cf-secret-2"), "no key leaves the server");
      await assert.rejects(consoleSettings(owner), refused(403));
    } finally {
      process.env = saved;
    }
  });

  test("payments list gateway webhooks with their shop, plan and whether they were handled", async () => {
    const db = pool();
    await db.query(
      `INSERT INTO vm.billing_order (id, shop_id, kind, plan, cycle, lines, base_paise, gst_paise, total_paise, method, provider, status, expires_at)
       VALUES ('bo_test1', 's_sai', 'start', 'growth', 'month', '[]', 19900, 3582, 23482, 'once', 'cashfree', 'paid', now() + interval '30 minutes')`
    );
    await db.query(
      `INSERT INTO vm.order_payment (id, shop_id, order_id, amount_paise, provider, status, refund_ref, expires_at)
       VALUES ('op_test1', 's_sai', 'o_test1', 12000, 'cashfree', 'refunding', 'rf_test1', now() + interval '30 minutes')`
    );
    await db.query(
      `INSERT INTO vm.webhook (provider, event_id, kind, payload, received_at, handled_at) VALUES
         ('cashfree', 'e1', 'payment', '{"kind":"payment","id":"bo_test1","status":"paid","amountPaise":23482,"eventId":"e1"}', now() - interval '2 minutes', now()),
         ('cashfree:s_sai', 'e2', 'refund', '{"kind":"refund","id":"rf_test1","status":"pending","eventId":"e2"}', now() - interval '20 minutes', NULL),
         ('cashfree', 'e3', 'mandate', '{"kind":"mandate","id":"bo_test1","status":"active","eventId":"e3"}', now() - interval '1 minute', NULL),
         ('whatsapp', 'e4', 'whatsapp', '{}', now(), NULL)`
    );
    const { events, refunds } = await gatewayEvents(admin);
    assert.deepEqual(
      events.map((e) => [e.gateway, e.kind, e.shopId, e.orderId, e.plan, e.amount, e.state]),
      [
        ["cashfree", "mandate", "s_sai", null, "growth", 23482, "waiting"],
        ["cashfree", "payment", "s_sai", null, "growth", 23482, "handled"],
        ["cashfree:s_sai", "refund", "s_sai", "o_test1", null, 12000, "failed"]
      ],
      "WhatsApp's webhooks stay out; one waiting over 5 minutes counts as failed"
    );
    assert.deepEqual(refunds.map((r) => [r.id, r.shopId, r.orderId, r.amount]), [["op_test1", "s_sai", "o_test1", 12000]]);
    const s = await consoleSettings(admin);
    assert.ok(s.plans.lastWebhook && s.shops.lastWebhook, "settings show when each gateway last reached us");
    await assert.rejects(gatewayEvents(owner), refused(403));
  });
});
