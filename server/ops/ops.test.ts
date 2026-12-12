import { test } from "node:test";
import assert from "node:assert/strict";
import { fingerprint, scrub } from "./issues";
import { routeName } from "./metrics";

test("personal details are scrubbed", () => {
  const out = scrub("Order for 9876543210 by asha@example.com paid to shop@okaxis with Bearer abcdefghijklmnopqrstuvwxyz0123456789ABCD");
  assert.doesNotMatch(out, /9876543210|asha@|okaxis|abcdefghijklmnop/);
});

test("the same problem from different builds and ids groups together", () => {
  const a = fingerprint({ source: "web", kind: "error", message: "Cannot read properties of undefined (reading 'token') at order 4512", detail: "TypeError\n    at Counter (https://www.vyapaarmate.com/_next/static/chunks/app-3f9a0c2b7d1e.js:12:345)", place: "/console/orders/o_abc123" });
  const b = fingerprint({ source: "web", kind: "error", message: "Cannot read properties of undefined (reading 'token') at order 9981", detail: "TypeError\n    at Counter (https://x.vercel.app/_next/static/chunks/app-77aa11bb22cc.js:12:999)", place: "/console/orders/o_zz9" });
  assert.equal(a, b);
  const c = fingerprint({ source: "web", kind: "error", message: "Something else", place: "/console" });
  assert.notEqual(a, c);
});

test("API routes group their ids", () => {
  assert.equal(routeName("GET", "/api/v2/admin/ops/issues/3f9a0c2b7d1e4a5f6b7c"), "api.v2.admin.ops.issues.:id");
  assert.equal(routeName("POST", "/api/v2/sync/push"), "api.v2.sync.push.post");
  assert.equal(routeName("GET", "/api/v2/shops/s_sai/documents"), "api.v2.shops.:id.documents");
});
