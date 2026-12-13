/**
 * Mitra against a local Postgres, with the AI Gateway replaced by a stub. Run with:
 *   VM_DATABASE_URL=postgres://vm:...@localhost:5432/vyapaarmate node --import tsx --test server/mitra/mitra.test.ts
 * Skipped without a local database. The database is reseeded first.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { isLocalDatabase, seedLocal } from "../dev/seed";
import { pool, query } from "../db";
import type { Grant } from "../sync/visibility";
import { askMitra, DAILY_CAP, tidy } from "./ask";
import { shopFacts } from "./facts";
import { vyapaarmateKnowledge } from "./knowledge";

const url = process.env.VM_DATABASE_URL ?? "";
const enabled = Boolean(url) && isLocalDatabase(url);
const owner: Grant = { accountId: "a_s_sai", role: "owner", shopId: "s_sai", phone: null, device: "test" };

type Sent = { model: string; messages: { role: string; content: string }[]; reasoning?: { effort: string }; providerOptions?: { gateway?: { zeroDataRetention?: boolean } } };
const realFetch = globalThis.fetch;
let sent: Sent | null = null;
function gateway(reply: string | null, status = 200) {
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body)) as Sent;
    return new Response(JSON.stringify(reply === null ? { error: { message: "down" } } : { choices: [{ message: { content: reply } }] }), { status });
  }) as typeof fetch;
}

test("answers keep VyapaarMate's voice: no emoji, no exclamation marks", () => {
  assert.equal(tidy("Make 60 dosa tomorrow! 🎉"), "Make 60 dosa tomorrow.");
  assert.equal(tidy("రేపు 60 దోసెలు!!"), "రేపు 60 దోసెలు.");
  assert.equal(tidy("## Tomorrow\n**Masala dosa**: 60 to 70\n* Idli: 55"), "Tomorrow\nMasala dosa: 60 to 70\n- Idli: 55");
});

test("Mitra knows VyapaarMate's plans and help", () => {
  const k = vyapaarmateKnowledge();
  assert.match(k, /Growth: ₹199 a month/);
  assert.match(k, /Cashfree/);
  assert.match(k, /Help centre:/);
});

describe("Mitra on real data", { skip: !enabled }, () => {
  before(async () => {
    await seedLocal(url, { quiet: true, adminPassword: "test-admin-pass" });
  });
  after(async () => {
    globalThis.fetch = realFetch;
    await pool().end();
    globalThis.__vmPool = undefined;
  });

  test("facts come from the shop's own rows only", async () => {
    const facts = await shopFacts("s_sai");
    assert.ok(facts);
    assert.match(facts!.text, /^Shop: Sri Sai Tiffins/);
    assert.match(facts!.text, /Menu \(\d+ items\): .*₹/);
    assert.match(facts!.text, /Today so far: \d+ orders/);
    const [other] = await query<{ name: string }>("SELECT data->>'name' AS name FROM vm.row WHERE tbl = 'shops' AND id = 's_bakes'");
    assert.ok(!facts!.text.includes(other.name), "nothing from another shop");
  });

  test("only the shop's own team can ask, and only when the gateway is set up", async () => {
    const customer: Grant = { accountId: "a_c", role: "customer", shopId: null, phone: "9000001001", device: "x" };
    await assert.rejects(askMitra(customer, { shopId: "s_sai", question: "sales?" }, "token"), /own team/);
    await assert.rejects(askMitra({ ...owner, shopId: "s_bakes" }, { shopId: "s_sai", question: "sales?" }, "token"), /own team/);
    await assert.rejects(askMitra(owner, { shopId: "s_sai", question: "sales?" }, null), /isn't switched on/);
  });

  test("a question goes to the open model with the shop's facts, in the asker's language", async () => {
    gateway("రేపు సుమారు 60 నుండి 70 మసాలా దోసెలు చేయండి! 🎉");
    const r = await askMitra(owner, { shopId: "s_sai", question: "రేపు ఎంత తయారు చేయాలి?", history: [{ q: "Hi", a: "Hello" }] }, "token");
    assert.equal(r.answer, "రేపు సుమారు 60 నుండి 70 మసాలా దోసెలు చేయండి.");
    assert.match(r.basis, /Nothing from other shops/);
    assert.equal(sent!.model, "openai/gpt-oss-120b");
    assert.equal(sent!.reasoning?.effort, "low");
    assert.equal(sent!.providerOptions?.gateway?.zeroDataRetention, true, "only providers that keep nothing");
    assert.ok(!/\b[6-9]\d{9}\b/.test(sent!.messages[0].content), "no phone numbers go to the model");
    const system = sent!.messages[0].content;
    assert.match(system, /Shop: Sri Sai Tiffins/);
    assert.match(system, /Never say you don't know/);
    assert.match(system, /language and script of the question/);
    assert.deepEqual(sent!.messages.slice(1).map((m) => m.role), ["user", "assistant", "user"]);
    assert.equal(sent!.messages.at(-1)!.content, "రేపు ఎంత తయారు చేయాలి?");
    const [used] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.mitra_use WHERE shop_id = 's_sai'");
    assert.equal(used.n, 1);
  });

  test("a gateway failure isn't counted and says to try again", async () => {
    gateway(null, 500);
    await assert.rejects(askMitra(owner, { shopId: "s_sai", question: "Best item?" }, "token"), /couldn't answer just now/);
    const [used] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.mitra_use WHERE shop_id = 's_sai'");
    assert.equal(used.n, 1);
  });

  test("plan limits: Free gets 10 a month, and every plan at most 30 a day", async () => {
    const [free] = await query<{ id: string }>("UPDATE vm.row SET data = jsonb_set(data, '{plan}', '\"FREE\"') WHERE tbl = 'shops' AND id = 's_anna' RETURNING id");
    const freeOwner: Grant = { ...owner, accountId: `a_${free.id}`, shopId: free.id };
    gateway("Fine.");
    await query("INSERT INTO vm.mitra_use (shop_id, account_id) SELECT $1, 'x' FROM generate_series(1, 9)", [free.id]);
    // Three questions at once for the last place: one is answered, the others are told the limit.
    const race = await Promise.allSettled([1, 2, 3].map(() => askMitra(freeOwner, { shopId: free.id, question: "Sales?" }, "token")));
    const answered = race.filter((r) => r.status === "fulfilled");
    assert.equal(answered.length, 1);
    assert.equal((answered[0] as PromiseFulfilledResult<{ left: number | null }>).value.left, 0);
    const [{ n }] = await query<{ n: number }>("SELECT count(*)::int AS n FROM vm.mitra_use WHERE shop_id = $1", [free.id]);
    assert.equal(n, 10);
    await assert.rejects(askMitra(freeOwner, { shopId: free.id, question: "Sales?" }, "token"), /this month's Mitra questions/);
    await query("INSERT INTO vm.mitra_use (shop_id, account_id) SELECT 's_sai', 'x' FROM generate_series(1, $1::int)", [DAILY_CAP]);
    await assert.rejects(askMitra(owner, { shopId: "s_sai", question: "Sales?" }, "token"), /today's questions/);
  });
});
