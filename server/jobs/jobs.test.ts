/**
 * Background work against a local Postgres:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/jobs/jobs.test.ts
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { pull, push, snapshot } from "../sync/service";
import type { Grant } from "../sync/visibility";
import { claim, enqueue, failed, MAX_ATTEMPTS } from "./queue";
import { handlers } from "./handlers";
import { runJobs } from "./run";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
process.env.VM_MSG_DRIVER = "log";
process.env.VM_PUSH_DRIVER = "log";

const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: "9000000101", device: "owner-jobs" };
const ramesh: Grant = { accountId: "a_ramesh", role: "customer", shopId: null, phone: "9000001001", device: "ramesh-jobs" };
let n = 0;
const mid = () => `j${Date.now().toString(36)}${(n++).toString(36).padStart(4, "0")}xx`;

describe("background work", { skip: !enabled && "set VM_DATABASE_URL to a local database" }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
    await query("INSERT INTO vm.push_token (token, account_id, platform, app) VALUES ('ExponentPushToken[ramesh]', 'a_ramesh', 'android', 'customer'), ('ExponentPushToken[sai]', 'a_s_sai', 'android', 'business')");
  });
  after(async () => {
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("an order's WhatsApp updates and notifications go out, and everyone sees them sent", async () => {
    const order = { id: mid(), name: "order.place", args: { shopId: "s_sai", customer: { name: "Ramesh Kumar", phone: "9000001001", updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_0_0", qty: 1 }], method: "CASH" }, at: Date.now() };
    const [placed] = await push(ramesh, [order]);
    assert.equal(placed.ok, true, placed.error);
    const [accepted] = await push(owner, [{ id: mid(), name: "order.status", args: { orderId: `o_${order.id}`, status: "ACCEPTED" }, at: Date.now() }]);
    assert.equal(accepted.ok, true, accepted.error);

    const queued = await query<{ kind: string }>("SELECT kind FROM vm.job WHERE status = 'queued' ORDER BY id");
    assert.ok(queued.some((j) => j.kind === "push.send"), "the counter is told about the new order");
    const cursor = (await snapshot(ramesh, { mine: true })).heads.s_sai;

    await runJobs({ deadlineMs: 10_000 });
    const left = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.job WHERE status IN ('queued', 'running')");
    assert.equal(left[0].n, 0);
    const messages = await query<{ status: string }>("SELECT data->>'status' AS status FROM vm.row WHERE tbl = 'messages' AND data->>'orderId' = $1", [`o_${order.id}`]);
    if (messages.length) assert.ok(messages.every((m) => m.status === "SENT"), JSON.stringify(messages));
    const seen = await pull(ramesh, { s_sai: cursor });
    if (messages.length) assert.ok(seen.shops.s_sai.events.some((e) => e.kind === "message.status"), "Ramesh's own message status reaches him");
  });

  test("a failing job is tried again later, then given up on", async () => {
    await enqueue("no.such.kind", {}, { dedupe: `bad:${Date.now()}` });
    await runJobs({ deadlineMs: 5_000 });
    const [job] = await query<{ status: string; attempts: number; wait: number }>(
      "SELECT status, attempts, extract(epoch FROM run_after - now())::int AS wait FROM vm.job WHERE kind = 'no.such.kind'"
    );
    assert.equal(job.status, "queued");
    assert.equal(job.attempts, 1);
    assert.ok(job.wait >= 20 && job.wait <= 31, `waits about 30 s, got ${job.wait}`);
    await query("UPDATE vm.job SET attempts = $1, run_after = now() WHERE kind = 'no.such.kind'", [MAX_ATTEMPTS - 1]);
    const [claimed] = await claim(1);
    assert.equal(await failed(claimed, new Error("still broken")), true);
    const [dead] = await query<{ status: string }>("SELECT status FROM vm.job WHERE kind = 'no.such.kind'");
    assert.equal(dead.status, "dead");
  });

  test("a paid plan changes only when the full amount was paid", async () => {
    const hook = async (paid: number, ordered: number, id: string) => {
      const [row] = await query<{ id: string }>("INSERT INTO vm.webhook (provider, event_id, kind, payload) VALUES ('cashfree', $1, 'PAYMENT_SUCCESS_WEBHOOK', $2) RETURNING id", [
        id,
        JSON.stringify({ type: "PAYMENT_SUCCESS_WEBHOOK", data: { order: { order_id: id, order_amount: ordered, order_currency: "INR", order_tags: { kind: "plan", shopId: "s_glow", plan: "PRO" } }, payment: { payment_status: "SUCCESS", payment_amount: paid, cf_payment_id: id } } })
      ]);
      await handlers["webhook.cashfree"]({ id: "0", kind: "webhook.cashfree", shop_id: null, payload: { webhookId: row.id }, attempts: 1 });
      return (await query<{ plan: string }>("SELECT data->>'plan' AS plan FROM vm.row WHERE tbl = 'shops' AND id = 's_glow'"))[0].plan;
    };
    await query("UPDATE vm.row SET data = data || '{\"plan\": \"STARTER\"}' WHERE tbl = 'shops' AND id = 's_glow'");
    assert.equal(await hook(1, 234.82, `short-${Date.now()}`), "STARTER", "a partial payment changes nothing");
    assert.equal(await hook(234.82, 234.82, `full-${Date.now()}`), "PRO");
  });

  test("the daily clean-up prunes old log entries and devices that far behind reload", async () => {
    await query("UPDATE vm.event SET created_at = now() - interval '40 days' WHERE shop_id = 's_sai'");
    const [head] = await query<{ seq: number }>("SELECT seq::int FROM vm.shop_head WHERE shop_id = 's_sai'");
    await handlers.retention({ id: "0", kind: "retention", shop_id: null, payload: {}, attempts: 1 });
    const [after2] = await query<{ floor: number }>("SELECT floor::int FROM vm.shop_head WHERE shop_id = 's_sai'");
    assert.equal(after2.floor, head.seq);
    const behind = await pull(owner, { s_sai: 0 });
    assert.equal(behind.shops.s_sai.reset, true);
  });
});
