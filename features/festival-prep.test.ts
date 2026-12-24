import assert from "node:assert/strict";
import { test } from "node:test";
import { festivalPrep, messageStart, offerStart, withHoliday } from "./festival-prep";
import { plannedFrom, READY_FESTIVALS, type Festival } from "./festivals";
import type { Offer, Shop } from "./sync/model";
import { seedWorld } from "./sync/seed";

const NOW = Date.parse("2027-10-20T10:00:00+05:30");
const festival: Festival = { id: "fs_1", ...plannedFrom(READY_FESTIVALS.find((f) => f.art === "deepavali")!) };
const world = seedWorld(NOW);
const shop: Shop = { ...world.shops.s_sai, plan: "PRO", holidays: [] };
const offer = (more: Partial<Offer>): Offer => ({ id: "f_x", shopId: shop.id, code: "SWEET10", title: "", percent: 10, minOrder: 0, active: true, uses: 0, ...more });

test("open that day until the owner marks it, and marking it back leaves other holidays alone", () => {
  assert.equal(festivalPrep(world, shop, festival, NOW).closed, null);
  assert.notEqual(festivalPrep(world, shop, festival, NOW).hours, "");
  const holidays = withHoliday({ holidays: ["2027-12-25"] }, festival, true);
  assert.deepEqual(holidays, ["2027-10-29", "2027-12-25"]);
  const closed = festivalPrep(world, { ...shop, holidays }, festival, NOW);
  assert.deepEqual([closed.closed, closed.hours], ["holiday", ""]);
  assert.deepEqual(withHoliday({ holidays }, festival, false), ["2027-12-25"]);
});

test("an offer that covers the day counts, one that ends before it or is off doesn't", () => {
  const prep = (o: Offer) => festivalPrep({ ...world, offers: { [o.id]: o } }, shop, festival, NOW).offer;
  assert.equal(prep(offer({ starts: "2027-10-22", ends: "2027-10-29" })), "SWEET10");
  assert.equal(prep(offer({ starts: "2027-10-22", ends: "2027-10-28" })), "");
  assert.equal(prep(offer({ code: "DEEPAVALI" })), "DEEPAVALI");
  assert.equal(prep(offer({ code: "DEEPAVALI", active: false })), "");
});

test("a plan without offers or messages, and a clinic, are asked only about their hours", () => {
  assert.deepEqual([festivalPrep(world, { ...shop, plan: "FREE" }, festival, NOW).offer, festivalPrep(world, { ...shop, plan: "FREE" }, festival, NOW).message], [null, null]);
  const clinic = festivalPrep(world, { ...shop, kind: "clinic" }, festival, NOW);
  assert.deepEqual([clinic.offer, clinic.message], [null, null]);
  assert.equal(typeof festivalPrep(world, shop, festival, NOW).message?.agreed, "number");
});

test("the forms start from the festival: its code until the day, its message two days before", () => {
  assert.deepEqual(offerStart(festival, NOW), { code: "DEEPAVALI", discount: "10", starts: "2027-10-20", ends: "2027-10-29" });
  assert.deepEqual(messageStart(festival, NOW, "DEEPAVALI"), { name: "Deepavali", words: "Deepavali is on Friday 29 October. Order early, so your order is ready in time. Use code DEEPAVALI at checkout.", day: "2027-10-27", time: "10:00" });
  assert.equal(messageStart(festival, Date.parse("2027-10-28T10:00:00+05:30"), "").day, "2027-10-29");
});
