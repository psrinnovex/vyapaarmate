import { test } from "node:test";
import assert from "node:assert/strict";
import { asksShopPhone, CHECKS, monthParts, monthValue, typedMobile } from "./checks";

test("a mobile number is grouped as it is typed and pasted", () => {
  assert.equal(typedMobile("98765"), "98765");
  assert.equal(typedMobile("987654"), "98765 4");
  assert.equal(typedMobile("9876543210"), "98765 43210");
  assert.equal(typedMobile("98765 432109"), "98765 43210");
  assert.equal(typedMobile("+91 98765 43210"), "98765 43210");
  assert.equal(typedMobile("+919876543210"), "98765 43210");
  assert.equal(typedMobile("09876543210"), "98765 43210");
  assert.equal(typedMobile("98a76-54"), "98765 4");
  assert.equal(typedMobile(""), "");
  // typing +91 by hand, one key at a time
  assert.equal(typedMobile("+91 98765 4321"), "98765 4321");
  assert.equal(typedMobile("0987"), "987");
  assert.equal(CHECKS.mobile(typedMobile("+91 98765 43210")), null);
});

test("a half-picked month or year stays picked", () => {
  assert.deepEqual(monthParts(""), { month: "", year: "" });
  assert.deepEqual(monthParts(monthValue("3", "")), { month: "3", year: "" });
  assert.deepEqual(monthParts(monthValue("", "2028")), { month: "", year: "2028" });
  assert.equal(monthValue("3", "2028"), "03/2028");
  assert.deepEqual(monthParts("3/2028"), { month: "3", year: "2028" });
  assert.deepEqual(monthParts("12 / 2030"), { month: "12", year: "2030" });
});

test("B03 asks for the shop's mobile for another business, or when no good number is known", () => {
  // While codes go by email an owner's account can have no mobile, so a new business needs one here.
  assert.equal(asksShopPhone({ another: true, phone: "98490 12345" }), true);
  assert.equal(asksShopPhone({ phone: "" }), true);
  assert.equal(asksShopPhone({ phone: "12345" }), true);
  assert.equal(asksShopPhone({ phone: "98490 12345" }), false);
  assert.equal(asksShopPhone({ another: true, phone: "", shopId: "s_mr" }), false, "fixing a business already sent");
});
