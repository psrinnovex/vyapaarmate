import assert from "node:assert/strict";
import { test } from "node:test";
import { createReporter } from "./report";

function reporter() {
  const sent: string[] = [];
  const r = createReporter({
    base: "",
    app: "web",
    device: () => "test-device",
    version: "test",
    area: () => "site",
    place: () => "/terms",
    fetch: (async (_url: string, init?: RequestInit) => {
      sent.push(String(init?.body));
      return new Response(null, { status: 204 });
    }) as typeof fetch
  });
  return { r, sent };
}

test("a page-change animation the browser cut short is not reported", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { r, sent } = reporter();
  for (const message of [
    "Transition was aborted because of invalid state. Viewport size changed",
    "Transition was aborted because of invalid state. Document hidden",
    "Skipping view transition because viewport size changed.",
    "View transition was skipped because document visibility state is hidden."
  ]) {
    r.error(new DOMException(message, "InvalidStateError"));
  }
  await r.flush();
  assert.deepEqual(sent, []);
});

test("a real error is still reported", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { r, sent } = reporter();
  r.error(new TypeError("items is undefined"));
  await r.flush();
  assert.equal(sent.length, 1);
  assert.match(sent[0], /TypeError: items is undefined/);
});

test("flush says whether the problems reached the team", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let status = 503;
  const r = createReporter({
    base: "",
    app: "app",
    device: () => "test-device",
    version: "test",
    area: () => "business",
    place: () => "/counter",
    fetch: (async () => new Response(null, { status })) as unknown as typeof fetch
  });
  assert.equal(await r.flush(), true, "nothing to send counts as sent");
  r.capture({ kind: "error", message: "Android crash: boom" });
  assert.equal(await r.flush(), false, "the server was away");
  status = 204;
  r.capture({ kind: "error", message: "Android crash: bang" });
  assert.equal(await r.flush(), true);
});
