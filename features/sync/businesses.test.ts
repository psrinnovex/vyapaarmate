import { test } from "node:test";
import assert from "node:assert/strict";
import { demoBusinesses, placeLine, reviewWords } from "./businesses";

test("each review status reads plainly for the owner", () => {
  assert.deepEqual(reviewWords("APPROVED"), { text: "Taking orders", tone: "ok" });
  assert.deepEqual(reviewWords("PENDING"), { text: "Waiting for approval", tone: "wait" });
  assert.deepEqual(reviewWords("REJECTED"), { text: "Needs changes", tone: "bad" });
});

test("a place line names area and city once", () => {
  assert.equal(placeLine({ area: "Benz Circle", city: "Vijayawada" }), "Benz Circle, Vijayawada");
  assert.equal(placeLine({ area: "Guntur", city: "Guntur" }), "Guntur");
  assert.equal(placeLine({ area: "", city: "Guntur" }), "Guntur");
});

test("the demo lists the shops this device knows, once each, marking the open one", () => {
  const shop = (id: string, status: "APPROVED" | "PENDING") => ({ id, name: id, local: "", script: "te", kind: "bakery", area: "A", city: "C", status, reviewNote: "" });
  const shops = { s_a: shop("s_a", "APPROVED"), s_b: shop("s_b", "PENDING") };
  const list = demoBusinesses(shops, ["s_a", "s_b", "s_a", "s_gone"], "s_b");
  assert.deepEqual(list.map((b) => [b.id, b.status, b.current]), [["s_a", "APPROVED", false], ["s_b", "PENDING", true]]);
});
