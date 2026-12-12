import { test } from "node:test";
import assert from "node:assert/strict";
import { RemoteLink, type LinkIssue, type StreamHandlers } from "./remote";
import { emptyWorld, type SyncEvent } from "./model";

/** A fake server: answers snapshot, pull and push, and records every call. */
function fakeServer(options: { heads?: Record<string, number>; pullAnswer?: () => unknown; pushStatus?: number } = {}) {
  const calls: { path: string; body: unknown }[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    const path = String(url);
    const body = JSON.parse(String(init?.body ?? "{}"));
    calls.push({ path, body });
    const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
    if (path.endsWith("/snapshot")) return reply(200, { world: emptyWorld(), heads: options.heads ?? { s_a: 5 }, account: null });
    if (path.endsWith("/pull")) return reply(200, options.pullAnswer?.() ?? { shops: { s_a: { events: [], head: 5 } } });
    if (path.endsWith("/push")) {
      if (options.pushStatus) return reply(options.pushStatus, { error: "Down" });
      return reply(200, { results: (body.mutations as { id: string }[]).map((m) => ({ mutationId: m.id, ok: true, shopId: "s_a", seq: 6 })) });
    }
    return reply(404, {});
  }) as unknown as typeof fetch;
  return { calls, fetchFn, pulls: () => calls.filter((c) => c.path.endsWith("/pull")).length };
}

function link(server: ReturnType<typeof fakeServer>, issues: LinkIssue[] = []) {
  let handlers: StreamHandlers | null = null;
  let url = "";
  const remote = new RemoteLink(
    {
      base: "",
      device: "devicetest01",
      fetch: server.fetchFn,
      openStream: (u, h) => {
        url = u;
        handlers = h;
        return { close: () => undefined };
      },
      onIssue: (issue) => issues.push(issue)
    },
    { shops: ["s_a"] }
  );
  const got: SyncEvent[] = [];
  remote.subscribe((events) => got.push(...events), () => undefined);
  return { remote, got, stream: () => handlers!, url: () => url };
}

const event = (seq: number, kind = "order.placed"): SyncEvent => ({ seq, id: `e${seq}`, shopId: "s_a", kind, summary: "", changes: [], at: Date.now(), by: "x", mutationId: null });
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

test("the stream is opened with the live protocol, the device and the followed shops", async () => {
  const server = fakeServer();
  const l = link(server);
  await l.remote.hello();
  assert.match(l.url(), /v=2/);
  assert.match(l.url(), /device=devicetest01/);
  assert.match(l.url(), /shops=s_a/);
  l.remote.close();
});

test("a reconnect pulls only when a business moved while the stream was closed", async () => {
  const server = fakeServer();
  const l = link(server);
  await l.remote.hello();
  l.stream().onOpen({ s_a: 5 });
  await tick(80);
  assert.equal(server.pulls(), 0, "nothing moved: no pull");
  l.stream().onOpen({ s_a: 7 });
  await tick(80);
  assert.equal(server.pulls(), 1, "moved: one pull");
  l.remote.close();
});

test("the next event from the stream is applied without a pull; a gap pulls", async () => {
  const server = fakeServer();
  const l = link(server);
  await l.remote.hello();
  l.stream().onEvent!("s_a", 6, event(6));
  assert.equal(l.got.length, 1);
  assert.equal(l.got[0].kind, "order.placed");
  await tick(80);
  assert.equal(server.pulls(), 0);
  l.stream().onEvent!("s_a", 6, event(6));
  assert.equal(l.got.length, 1, "a repeat is ignored");
  l.stream().onEvent!("s_a", 9, event(9));
  await tick(80);
  assert.equal(server.pulls(), 1, "a gap is filled by a pull");
  l.remote.close();
});

test("an event with nothing for this device moves its place without a pull", async () => {
  const server = fakeServer();
  const l = link(server);
  await l.remote.hello();
  l.stream().onEvent!("s_a", 6, null);
  l.stream().onEvent!("s_a", 7, event(7));
  await tick(80);
  assert.equal(l.got.length, 1);
  assert.equal(server.pulls(), 0);
  l.remote.close();
});

test("directory changes reach shops this device does not follow, quietly", async () => {
  const server = fakeServer();
  const l = link(server);
  await l.remote.hello();
  const change = { table: "shops" as const, op: "patch" as const, id: "s_b", patch: { open: false } };
  l.stream().onDirectory!("s_b", [change]);
  assert.equal(l.got.length, 1);
  assert.equal(l.got[0].kind, "sync.follow");
  l.stream().onDirectory!("s_a", [{ ...change, id: "s_a" }]);
  assert.equal(l.got.length, 1, "followed shops come through their own log");
  l.remote.close();
});

test("after a change is sent, the stream's event confirms it without an extra pull", async () => {
  const server = fakeServer();
  const l = link(server);
  await l.remote.hello();
  l.stream().onOpen({ s_a: 5 });
  await l.remote.push({ role: "owner", shopId: "s_a", device: "devicetest01" }, [{ id: "m1aaaaaaaaaaaa", name: "shop.open", args: { shopId: "s_a", open: true }, at: Date.now() }]);
  l.stream().onEvent!("s_a", 6, { ...event(6, "shop.open"), mutationId: "m1aaaaaaaaaaaa" });
  await tick(1_700);
  assert.equal(server.pulls(), 0);
  l.remote.close();
});

test("server errors and repeated failures are reported for System health", async () => {
  const server = fakeServer({ pushStatus: 503 });
  const issues: LinkIssue[] = [];
  const l = link(server, issues);
  await l.remote.hello();
  await assert.rejects(l.remote.push({ role: "owner", shopId: "s_a", device: "devicetest01" }, [{ id: "m2aaaaaaaaaaaa", name: "shop.open", args: { shopId: "s_a", open: true }, at: Date.now() }]));
  assert.equal(issues.length, 1);
  assert.equal(issues[0].kind, "network");
  assert.match(issues[0].message, /503/);
  l.remote.close();
});
