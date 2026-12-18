import { test } from "node:test";
import assert from "node:assert/strict";
import { sectionAt, tabScrollX } from "./menu-scroll";

const tops = [
  { id: "dosa", at: 300 },
  { id: "biryani", at: 900 },
  { id: "desserts", at: 1400 },
  { id: "snacks", at: 1600 },
];

test("marks the first section above the menu and nothing on an empty menu", () => {
  assert.equal(sectionAt({ y: 0, tops, end: false, current: null }), "dosa");
  assert.equal(sectionAt({ y: 0, tops: [], end: false, current: null }), null);
});

test("marks the section whose heading has reached the tabs", () => {
  assert.equal(sectionAt({ y: 899, tops, end: false, current: "dosa" }), "biryani");
  assert.equal(sectionAt({ y: 880, tops, end: false, current: "dosa" }), "dosa");
  assert.equal(sectionAt({ y: 1450, tops, end: false, current: "biryani" }), "desserts");
});

test("at the end of the page marks the last section, unless the one tapped is still in view", () => {
  assert.equal(sectionAt({ y: 1500, tops, end: true, current: "biryani" }), "snacks");
  assert.equal(sectionAt({ y: 1500, tops, end: true, current: "snacks" }), "snacks");
  assert.equal(sectionAt({ y: 1300, tops, end: true, current: "desserts" }), "desserts");
});

test("a menu shorter than the screen keeps the first section marked at the top", () => {
  assert.equal(sectionAt({ y: 0, tops, end: true, current: null }), "dosa");
});

test("the marked tab is centred in the strip without scrolling past its start", () => {
  assert.equal(tabScrollX({ x: 400, w: 80 }, 360), 260);
  assert.equal(tabScrollX({ x: 20, w: 80 }, 360), 0);
  assert.equal(tabScrollX(undefined, 360), null);
});
