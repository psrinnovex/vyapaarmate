import { test } from "node:test";
import assert from "node:assert/strict";

// A demo page: the store reads where it runs when it loads, so the page is set up before the import
const saved = new Map<string, string>([["demo:vyapaarmate.customer.v1", JSON.stringify({ profile: { signedIn: false, name: "", phone: "" } })]]);
Object.assign(globalThis, {
  window: { location: { pathname: "/demo/me" }, addEventListener() {} },
  localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) }
});

test("on a demo page the visitor is always signed in as a sample customer", async () => {
  const { getShopState, setProfile } = await import("./store");
  const { profile } = getShopState();
  assert.equal(profile.signedIn, true);
  assert.equal(profile.name, "Priya Sharma");
  assert.equal(profile.verified, "9000001002");
  // Signing out does not hold on a demo page, and the real key is never written
  setProfile({ signedIn: false, verified: "" });
  assert.equal(getShopState().profile.signedIn, true);
  assert.equal(getShopState().profile.verified, "9000001002");
  assert.deepEqual([...saved.keys()], ["demo:vyapaarmate.customer.v1"]);
  // A name the visitor typed in the demo stays
  setProfile({ name: "Asha" });
  assert.equal(getShopState().profile.name, "Asha");
});
