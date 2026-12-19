import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlanId } from "../billing/plans";
import { businessLimit, demoBusinesses, placeLine, reviewWords } from "./businesses";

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

test("how many businesses an owner may run follows the best plan among them", () => {
  assert.deepEqual(businessLimit([]), { used: 0, allowed: 1, plan: "free", note: null }, "a first business is always allowed");
  const free = businessLimit(["free"]);
  assert.deepEqual([free.used, free.allowed, free.plan], [1, 1, "free"]);
  assert.match(free.note ?? "", /^Free covers 1 business, so move it to Growth for up to 3 or Pro for up to 10 in Plan and billing$/);
  assert.equal(businessLimit(["growth"]).note, null);
  assert.deepEqual([businessLimit(["free", "growth"]).allowed, businessLimit(["free", "growth"]).note], [3, null], "one business on Growth lifts the owner to 3");
  assert.match(businessLimit(["growth", "free", "free"]).note ?? "", /^Growth covers up to 3 businesses/);
  assert.equal(businessLimit(["pro", "free", "free"]).note, null);
  assert.equal(businessLimit([...Array.from({ length: 9 }, (): PlanId => "free"), "pro" as const]).used, 10);
  assert.match(businessLimit([...Array.from({ length: 9 }, (): PlanId => "free"), "pro" as const]).note ?? "", /^Pro covers up to 10 businesses/);
  assert.match(businessLimit(["free", "free"]).note ?? "", /^Free covers 1 business, so move one to Growth/, "after a plan ends, the businesses stay and no more can be added");
  for (const note of [free.note, businessLimit(["growth", "free", "free"]).note]) assert.doesNotMatch(note ?? "", /[.!]$/);
});

test("the demo list carries each business's plan", () => {
  const shops = { s_a: { id: "s_a", name: "A", local: "", script: "te", kind: "bakery", area: "A", city: "C", status: "APPROVED" as const, reviewNote: "", plan: "GROWTH" as const } };
  assert.equal(demoBusinesses(shops, ["s_a"], "s_a")[0].plan, "growth");
});

test("each business carries its logo and the photos its card shows, as Home's cards do", () => {
  const base = { id: "s_a", name: "A", local: "", script: "te", kind: "bakery", area: "A", city: "C", status: "APPROVED" as const, reviewNote: "" };
  const shops = { s_a: { ...base, logo: "m_logo", cover: "m_front", photos: ["m_logo", "m_front", "m_side"] }, s_b: { ...base, id: "s_b" } };
  const [withPhotos, without] = demoBusinesses(shops, ["s_a", "s_b"], "s_a");
  assert.deepEqual([withPhotos.logo, withPhotos.photos], ["m_logo", ["m_front", "m_side"]], "the front photo first, the logo only as the badge");
  assert.deepEqual([without.logo, without.photos], ["", []]);
});
