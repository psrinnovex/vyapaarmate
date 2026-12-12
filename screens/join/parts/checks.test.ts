import { test } from "node:test";
import assert from "node:assert/strict";
import { CHECKS, typedMobile } from "./checks";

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
