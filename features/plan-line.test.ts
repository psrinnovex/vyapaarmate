import { test } from "node:test";
import assert from "node:assert/strict";
import { planLine } from "./plan-line";

test("Plan and billing on More names the shop's own plan", () => {
  assert.equal(planLine({ plan: "FREE" }), "Free");
  assert.equal(planLine({ plan: "GROWTH", planStatus: "active" }), "Growth");
  assert.equal(planLine({ plan: "PRO", planStatus: "active" }), "Pro");
  // free months end on a day in India
  assert.equal(planLine({ plan: "PRO", planStatus: "trialing", planEnds: Date.parse("2027-05-25T20:00:00Z") }), "Pro, free till 26 May");
  // a trial with no end date is just the plan
  assert.equal(planLine({ plan: "PRO", planStatus: "trialing", planEnds: null }), "Pro");
});
