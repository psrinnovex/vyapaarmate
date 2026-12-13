import { test } from "node:test";
import assert from "node:assert/strict";
import { seal, unseal } from "./secrets";

test("a sealed secret opens again only for the same shop", () => {
  const sealed = seal("cfsk_ma_prod_abc123", "s_one");
  assert.match(sealed, /^v1\./);
  assert.ok(!sealed.includes("cfsk_ma_prod_abc123"));
  assert.equal(unseal(sealed, "s_one"), "cfsk_ma_prod_abc123");
  assert.throws(() => unseal(sealed, "s_two"));
  assert.notEqual(seal("same", "s_one"), seal("same", "s_one"), "each seal is different");
});

test("a changed sealed value does not open", () => {
  const [v, iv, tag, data] = seal("cfsk_ma_prod_abc123", "s_one").split(".");
  const flipped = Buffer.from(data, "base64url");
  flipped[0] ^= 1;
  assert.throws(() => unseal([v, iv, tag, flipped.toString("base64url")].join("."), "s_one"));
});

test("a live site without VM_SECRETS_KEY refuses to seal", () => {
  const env = process.env as Record<string, string | undefined>;
  const before = env.NODE_ENV;
  env.NODE_ENV = "production";
  delete env.VM_SECRETS_KEY;
  assert.throws(() => seal("x", "s_one"), /isn't switched on/);
  env.VM_SECRETS_KEY = "k".repeat(40);
  assert.equal(unseal(seal("x", "s_one"), "s_one"), "x");
  delete env.VM_SECRETS_KEY;
  env.NODE_ENV = before;
});
