import { test } from "node:test";
import assert from "node:assert/strict";
import { monthsLater, periodEnd } from "./plans";

const ist = (wall: string) => Date.parse(`${wall}+05:30`);

test("months are counted on India's calendar, whatever the server's clock zone", () => {
  assert.equal(monthsLater(ist("2026-12-14T05:48:57"), 3), ist("2027-03-14T05:48:57"));
  // 31 January, 2 am in India, is still 30 January in UTC: one month on is 28 February in India.
  assert.equal(monthsLater(ist("2027-01-31T02:00:00"), 1), ist("2027-02-28T02:00:00"));
  assert.equal(periodEnd(ist("2027-01-31T02:00:00"), "month"), ist("2027-02-28T02:00:00"));
  // 1 March, 3 am in India, is 28 February in UTC: a month on is 1 April in India, not 28 March.
  assert.equal(periodEnd(ist("2027-03-01T03:00:00"), "month"), ist("2027-04-01T03:00:00"));
  assert.equal(periodEnd(ist("2028-02-29T01:00:00"), "year"), ist("2029-02-28T01:00:00"));
});
