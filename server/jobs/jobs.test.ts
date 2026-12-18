/**
 * Background work against a local Postgres:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/jobs/jobs.test.ts
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import { pushKey, sealPushToken, sendPush } from "../notify/push";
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

  test("on a live site without WhatsApp, an update shows as not sent until the owner sends it from their phone", async () => {
    const env = process.env as Record<string, string | undefined>;
    const was = env.NODE_ENV;
    env.NODE_ENV = "production";
    const log = console.log;
    console.log = () => undefined;
    try {
      const order = { id: mid(), name: "order.place", args: { shopId: "s_sai", customer: { name: "Ramesh Kumar", phone: "9000001001", updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: "i_s_sai_0_0", qty: 1 }], method: "CASH" }, at: Date.now() };
      assert.equal((await push(ramesh, [order]))[0].ok, true);
      assert.equal((await push(owner, [{ id: mid(), name: "order.status", args: { orderId: `o_${order.id}`, status: "ACCEPTED" }, at: Date.now() }]))[0].ok, true);
      await runJobs({ deadlineMs: 10_000 });
      const messages = await query<{ id: string; status: string }>("SELECT id, data->>'status' AS status FROM vm.row WHERE tbl = 'messages' AND data->>'orderId' = $1", [`o_${order.id}`]);
      assert.ok(messages.length >= 1);
      assert.ok(messages.every((m) => m.status === "FAILED"), JSON.stringify(messages));
      // Another shop's owner can't touch it; the shop's own owner marks it sent once it went from their phone.
      const glow: Grant = { accountId: "a_s_glow", role: "owner", shopId: "s_glow", phone: "9000000102", device: "glow-jobs" };
      assert.equal((await push(glow, [{ id: mid(), name: "message.sent", args: { messageId: messages[0].id }, at: Date.now() }]))[0].ok, false);
      const [sent] = await push(owner, [{ id: mid(), name: "message.sent", args: { messageId: messages[0].id }, at: Date.now() }]);
      assert.equal(sent.ok, true, sent.error);
      const [after] = await query<{ status: string }>("SELECT data->>'status' AS status FROM vm.row WHERE tbl = 'messages' AND id = $1", [messages[0].id]);
      assert.equal(after.status, "SENT");
    } finally {
      env.NODE_ENV = was;
      console.log = log;
    }
  });

  test("a team invite goes by email to someone added without a mobile number, and on WhatsApp otherwise", async () => {
    const lines: string[] = [];
    const log = console.log;
    console.log = (...args: unknown[]) => void lines.push(args.join(" "));
    try {
      const job = (payload: Record<string, unknown>) => ({ id: 0, kind: "team.invite", payload, attempts: 0, shopId: "s_sai" }) as unknown as Parameters<(typeof handlers)["team.invite"]>[0];
      await handlers["team.invite"](job({ email: "meena@example.com", name: "Meena", by: "Venkata Ramana", shop: "Sri Sai Tiffins", job: "Cashier", url: "https://www.vyapaarmate.com/console/sign-in#email=meena%40example.com" }));
      await handlers["team.invite"](job({ phone: "9988766554", text: "Venkata Ramana added you to Sri Sai Tiffins on VyapaarMate as Manager." }));
    } finally {
      console.log = log;
    }
    assert.ok(lines.some((l) => l.includes("[email] to meena@example.com: Venkata Ramana added you to Sri Sai Tiffins on VyapaarMate")));
    assert.ok(lines.some((l) => l.startsWith("[whatsapp update] 9988766554: VyapaarMate: Venkata Ramana added you")));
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

  test("the daily clean-up prunes old log entries and devices that far behind reload", async () => {
    await query("UPDATE vm.event SET created_at = now() - interval '40 days' WHERE shop_id = 's_sai'");
    const [head] = await query<{ seq: number }>("SELECT seq::int FROM vm.shop_head WHERE shop_id = 's_sai'");
    await handlers.retention({ id: "0", kind: "retention", shop_id: null, payload: {}, attempts: 1 });
    const [after2] = await query<{ floor: number }>("SELECT floor::int FROM vm.shop_head WHERE shop_id = 's_sai'");
    assert.equal(after2.floor, head.seq);
    const behind = await pull(owner, { s_sai: 0 });
    assert.equal(behind.shops.s_sai.reset, true);
  });
  test("phones' push tokens are kept sealed, still reach the phone, and dead ones are removed", async () => {
    const token = "ExponentPushToken[sealedphone]";
    await query("INSERT INTO vm.push_token (token, token_sealed, account_id, platform, app) VALUES ($1, $2, 'a_ramesh', 'ios', 'customer')", [pushKey(token), sealPushToken(token)]);
    const stored = await query<{ token: string; token_sealed: string }>("SELECT token, token_sealed FROM vm.push_token WHERE token_sealed IS NOT NULL");
    assert.equal(stored.length, 1);
    assert.ok(!stored[0].token.includes("sealedphone") && !stored[0].token_sealed.includes("sealedphone"), "the token is not readable in the database");
    const realFetch = globalThis.fetch;
    let sent: string[] = [];
    process.env.VM_PUSH_DRIVER = "expo";
    try {
      globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
        const messages = JSON.parse(String(init?.body)) as { to: string }[];
        sent = messages.map((m) => m.to);
        return new Response(JSON.stringify({ data: messages.map((m) => (m.to === token ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" })) }), { status: 200 });
      }) as typeof fetch;
      assert.equal(await sendPush({ to: { accountId: "a_ramesh" }, title: "Order ready", body: "Collect it at the counter" }), 1);
    } finally {
      globalThis.fetch = realFetch;
      process.env.VM_PUSH_DRIVER = "log";
    }
    assert.deepEqual(sent.sort(), ["ExponentPushToken[ramesh]", token].sort(), "both the sealed and an older plain token are sent to");
    const left = await query<{ token: string }>("SELECT token FROM vm.push_token WHERE account_id = 'a_ramesh'");
    assert.deepEqual(left.map((r) => r.token), ["ExponentPushToken[ramesh]"], "the dead phone is removed by its key");
  });
});
