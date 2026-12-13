import { test } from "node:test";
import assert from "node:assert/strict";
import { isSealed, open, reseal, seal, unseal } from "./secrets";
import { pepper } from "./auth/tokens";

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
  assert.throws(() => seal("x", "s_one"), /can't be saved yet/);
  env.VM_SECRETS_KEY = "k".repeat(40);
  assert.equal(unseal(seal("x", "s_one"), "s_one"), "x");
  delete env.VM_SECRETS_KEY;
  env.NODE_ENV = before;
});

test("a live site without VM_AUTH_SECRET refuses to sign codes and links", () => {
  const env = process.env as Record<string, string | undefined>;
  const before = { node: env.NODE_ENV, vm: env.VM_AUTH_SECRET, auth: env.AUTH_SECRET };
  env.NODE_ENV = "production";
  delete env.VM_AUTH_SECRET;
  delete env.AUTH_SECRET;
  try {
    assert.throws(() => pepper(), /can't be checked yet/);
    env.VM_AUTH_SECRET = "p".repeat(40);
    assert.equal(pepper(), "p".repeat(40));
  } finally {
    env.NODE_ENV = before.node;
    env.VM_AUTH_SECRET = before.vm;
    env.AUTH_SECRET = before.auth;
    if (before.vm === undefined) delete env.VM_AUTH_SECRET;
    if (before.auth === undefined) delete env.AUTH_SECRET;
  }
});

test("the key can be changed: values sealed with the previous key still open", () => {
  const env = process.env as Record<string, string | undefined>;
  env.VM_SECRETS_KEY = "a".repeat(40);
  const old = seal("cfsk_ma_prod_abc123", "s_one");
  env.VM_SECRETS_KEY = "b".repeat(40);
  assert.throws(() => unseal(old, "s_one"), "the new key alone can't open it");
  env.VM_SECRETS_KEY_PREVIOUS = "a".repeat(40);
  assert.equal(unseal(old, "s_one"), "cfsk_ma_prod_abc123");
  const fresh = seal("x", "s_one");
  delete env.VM_SECRETS_KEY_PREVIOUS;
  assert.equal(unseal(fresh, "s_one"), "x", "new values use the new key");
  delete env.VM_SECRETS_KEY;
});

test("sealed values are told apart from plain ones", () => {
  assert.equal(isSealed(seal("JBSWY3DPEHPK3PXP", "a_admin")), true);
  assert.equal(isSealed("JBSWY3DPEHPK3PXP"), false);
  assert.equal(isSealed("ExponentPushToken[abc]"), false);
});

test("a value sealed with the previous key is sealed again with the new one", () => {
  const env = process.env as Record<string, string | undefined>;
  env.VM_SECRETS_KEY = "a".repeat(40);
  const old = seal("cfsk_ma_prod_abc123", "s_one");
  assert.equal(reseal(old, "s_one"), null, "already uses the current key");
  env.VM_SECRETS_KEY = "b".repeat(40);
  env.VM_SECRETS_KEY_PREVIOUS = "a".repeat(40);
  assert.deepEqual(open(old, "s_one"), { value: "cfsk_ma_prod_abc123", stale: true });
  const fresh = reseal(old, "s_one")!;
  assert.deepEqual(open(fresh, "s_one"), { value: "cfsk_ma_prod_abc123", stale: false });
  delete env.VM_SECRETS_KEY_PREVIOUS;
  assert.equal(unseal(fresh, "s_one"), "cfsk_ma_prod_abc123", "opens once the old key is removed");
  delete env.VM_SECRETS_KEY;
});
