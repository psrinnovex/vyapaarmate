import { test } from "node:test";
import assert from "node:assert/strict";
import { canSee, orderAudience, publicShop, type Grant } from "./visibility";

const asha: Grant = { accountId: "a_asha", role: "customer", shopId: null, phone: null, device: "asha-web" };
const ravi: Grant = { accountId: "a_ravi", role: "customer", shopId: null, phone: null, device: "ravi-web" };
const owner: Grant = { accountId: "a_meena", role: "customer", shopId: null, phone: "9876543210", device: "meena-phone" };

test("an order placed by someone signed in by email is theirs through the account, not the number they typed", () => {
  const audience = orderAudience({ id: "o_1", phone: "9876543210", account: "a_asha" });
  assert.equal(canSee(asha, audience), true);
  assert.equal(canSee(ravi, audience), false);
  // The number's own checked account sees it too: the shop may call that number about it.
  assert.equal(canSee(owner, audience), true);
});

test("orders without an account keep the phone and tracking link rules", () => {
  const audience = orderAudience({ id: "o_2", phone: "9876543210" });
  assert.equal(audience, "p:9876543210|o:o_2");
  assert.equal(canSee(asha, audience), false);
  assert.equal(canSee({ ...ravi, orderIds: new Set(["o_2"]) }, audience), true);
});

test("customers never receive a business's plan, free months or suspension", () => {
  const shown = publicShop({ id: "s_1", name: "Dosa Corner", plan: "PRO", planStatus: "trialing", founding: true, suspended: { at: 1, reason: "Checks" } });
  assert.deepEqual(shown, { id: "s_1", name: "Dosa Corner" });
});
