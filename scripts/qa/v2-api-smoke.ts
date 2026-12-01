/**
 * Drives the v2 API the way the apps do: customers and owners sign in with codes, an admin with a
 * password and an authenticator code, then they order, accept and follow each other live.
 *
 *   BASE=http://localhost:3100 ADMIN_PASSWORD=... ADMIN_TOTP=... npx tsx scripts/qa/v2-api-smoke.ts
 *
 * Needs a dev server against a freshly seeded LOCAL database (codes are returned in development).
 */
import assert from "node:assert/strict";
import { totpAt } from "../../server/auth/totp";

const BASE = process.env.BASE ?? "http://localhost:3100";

class Device {
  cookie = "";
  token = "";
  constructor(readonly id: string, readonly kind: "web" | "app" = "web") {}

  async call(path: string, body?: unknown) {
    const headers: Record<string, string> = { "x-vm-device": this.id, Origin: BASE };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.cookie) headers.Cookie = this.cookie;
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const response = await fetch(`${BASE}${path}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = response.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const data = await response.json();
    return { status: response.status, data };
  }

  async codeSignIn(phone: string, purpose: "customer" | "business", name?: string) {
    const start = await this.call("/api/v2/auth/code", { phone, purpose });
    assert.equal(start.status, 200, JSON.stringify(start.data));
    assert.match(start.data.devCode, /^\d{6}$/);
    const wrong = await this.call("/api/v2/auth/code/verify", { otpId: start.data.otpId, phone, code: start.data.devCode === "000000" ? "111111" : "000000", purpose, kind: this.kind });
    assert.equal(wrong.status, 400);
    const done = await this.call("/api/v2/auth/code/verify", { otpId: start.data.otpId, phone, code: start.data.devCode, purpose, kind: this.kind, name });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    if (done.data.token) this.token = done.data.token;
    const reuse = await this.call("/api/v2/auth/code/verify", { otpId: start.data.otpId, phone, code: start.data.devCode, purpose, kind: this.kind });
    assert.equal(reuse.status, 400, "a code works once");
    return done.data.account;
  }
}

const mid = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

async function main() {
  const ramesh = new Device("ramesh-phone-qa", "app");
  const account = await ramesh.codeSignIn("9000001001", "customer");
  assert.equal(account.role, "customer");
  assert.ok(ramesh.token, "apps get a bearer token");

  const owner = new Device("sai-counter-qa");
  const ownerAccount = await owner.codeSignIn("9000000101", "business");
  assert.equal(ownerAccount.shopId, "s_sai");
  const stranger = new Device("stranger-qa");
  const unknownBusiness = await stranger.call("/api/v2/auth/code", { phone: "9111111111", purpose: "business" });
  assert.equal(unknownBusiness.status, 404);

  const ownerView = await owner.call("/api/v2/sync/snapshot", { shops: ["s_sai"] });
  assert.equal(ownerView.status, 200);
  const cursor = ownerView.data.heads.s_sai as number;
  assert.ok(Object.keys(ownerView.data.world.customers).length > 0);
  assert.ok(ownerView.data.world.history.length > 0);

  const menu = await ramesh.call("/api/v2/sync/snapshot", { shops: ["s_sai"], mine: true, directory: true });
  assert.equal(menu.status, 200);
  assert.ok(Object.values(menu.data.world.orders).every((o) => (o as { phone: string }).phone === "9000001001"));
  const item = Object.values(menu.data.world.items as Record<string, { id: string; shopId: string; available: boolean; stock: number | null }>).find((i) => i.shopId === "s_sai" && i.available && (i.stock === null || i.stock > 2))!;

  const orderId = mid();
  const placed = await ramesh.call("/api/v2/sync/push", {
    mutations: [{ id: orderId, name: "order.place", args: { shopId: "s_sai", customer: { name: "Ramesh Kumar", phone: "9000001001", updates: true, offers: false }, type: "PICKUP", lines: [{ itemId: item.id, qty: 1 }], method: "UPI" }, at: Date.now() }]
  });
  assert.equal(placed.status, 200);
  assert.equal(placed.data.results[0].ok, true, placed.data.results[0].error);

  const seen = await owner.call("/api/v2/sync/pull", { cursors: { s_sai: cursor } });
  const event = seen.data.shops.s_sai.events.find((e: { mutationId: string }) => e.mutationId === orderId);
  assert.ok(event, "the counter sees the new order");

  const accept = mid();
  const accepted = await owner.call("/api/v2/sync/push", { mutations: [{ id: accept, name: "order.status", args: { orderId: `o_${orderId}`, status: "ACCEPTED" }, at: Date.now() }] });
  assert.equal(accepted.data.results[0].ok, true, accepted.data.results[0].error);

  const tracking = await ramesh.call("/api/v2/sync/pull", { cursors: { s_sai: placed.data.results[0].seq } });
  const update = tracking.data.shops.s_sai.events.find((e: { changes: { table: string; id: string }[] }) => e.changes.some((c) => c.table === "orders" && c.id === `o_${orderId}`));
  assert.ok(update, "the customer sees the order accepted");

  const nosy = await stranger.call("/api/v2/sync/pull", { cursors: { s_sai: cursor } });
  assert.ok(!JSON.stringify(nosy.data).includes("9000001001"), "a stranger never sees Ramesh's number");

  const sneaky = await stranger.call("/api/v2/sync/push", { mutations: [{ id: mid(), name: "order.status", args: { orderId: `o_${orderId}`, status: "CANCELLED", reason: "x" }, at: Date.now() }] });
  assert.equal(sneaky.data.results[0].ok, false);

  // Admin: password, then authenticator.
  const admin = new Device("admin-web-qa");
  const badPassword = await admin.call("/api/v2/auth/password", { login: "admin@pshrinnovex.in", password: "nope-nope", app: "admin" });
  assert.equal(badPassword.status, 401);
  const first = await admin.call("/api/v2/auth/password", { login: "admin@pshrinnovex.in", password: process.env.ADMIN_PASSWORD, app: "admin" });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.next, "two-step");
  const early = await admin.call("/api/v2/sync/snapshot", { shops: ["*"] });
  assert.equal(early.status, 403, "no admin data before the two-step check");
  const second = await admin.call("/api/v2/auth/two-step", { code: totpAt(process.env.ADMIN_TOTP!, Date.now()) });
  assert.equal(second.status, 200, JSON.stringify(second.data));
  const all = await admin.call("/api/v2/sync/snapshot", { shops: ["*"] });
  assert.equal(all.status, 200);
  assert.ok(Object.keys(all.data.world.shops).length >= 7);

  const out = await ramesh.call("/api/v2/auth/sign-out", {});
  assert.equal(out.status, 200);
  const after = await ramesh.call("/api/v2/auth/me");
  assert.equal(after.data.account, null);
  console.log("v2 API smoke: all checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
