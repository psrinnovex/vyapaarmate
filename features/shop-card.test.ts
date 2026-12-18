import { test } from "node:test";
import assert from "node:assert/strict";
import type { Shop } from "./sync/model";
import { awayText, cardColumns, cardPhotos, placeLine, waysOf } from "./shop-card";

const base = { kind: "tiffin", area: "Shamanna Reddy Layout", city: "Bengaluru", delivery: false, deliveryFee: 0 } as unknown as Shop;
const shop = (over: Partial<Shop>) => ({ ...base, ...over }) as Shop;

test("the card shows the front photo first, then the others, each once, at most six", () => {
  assert.deepEqual(cardPhotos(shop({ cover: "c", photos: ["p1", "c", "", "p2"] })), ["c", "p1", "p2"]);
  assert.deepEqual(cardPhotos(shop({ cover: null, photos: ["p1"] })), ["p1"]);
  assert.deepEqual(cardPhotos(shop({ cover: "c", photos: ["1", "2", "3", "4", "5", "6", "7"] })), ["c", "1", "2", "3", "4", "5"]);
  assert.deepEqual(cardPhotos(shop({})), []);
});

test("the logo is the badge, never one of the photos", () => {
  assert.deepEqual(cardPhotos(shop({ logo: "l", cover: "l", photos: ["p"] })), ["p"]);
});

test("ways to order follow the shop's own ordering rules, with the delivery fee", () => {
  assert.deepEqual(waysOf(shop({})), ["Pickup", "Eat here"]);
  assert.deepEqual(waysOf(shop({ delivery: true, deliveryFee: 2000 })), ["Pickup", "Eat here", "Delivery ₹20"]);
  assert.deepEqual(waysOf(shop({ kind: "bakery", delivery: true, deliveryFee: 0 })), ["Pickup", "Free delivery"]);
  assert.deepEqual(waysOf(shop({ pickup: false, dineIn: false, delivery: true, deliveryFee: 3000 })), ["Delivery ₹30"]);
  // The server keeps one way open, so a shop with every way off still takes pickup.
  assert.deepEqual(waysOf(shop({ kind: "kirana", pickup: false })), ["Pickup"]);
});

test("salons and clinics show no ways to order, their status line says how they work", () => {
  assert.deepEqual(waysOf(shop({ kind: "salon" })), []);
  assert.deepEqual(waysOf(shop({ kind: "clinic", delivery: true })), []);
});

test("distance reads in metres under a kilometre and drops the decimal from 10 km", () => {
  assert.equal(awayText(null), "");
  assert.equal(awayText(0.04), "100 m away");
  assert.equal(awayText(0.46), "500 m away");
  assert.equal(awayText(2.44), "2.4 km away");
  assert.equal(awayText(12.6), "13 km away");
});

test("the place line is short enough for half a phone: the kind, then the distance, or the area while it is unknown", () => {
  assert.equal(placeLine(shop({}), 1.2, "Tiffin centre"), "Tiffin centre, 1.2 km away");
  assert.equal(placeLine(shop({}), null, "Tiffin centre"), "Tiffin centre, Shamanna Reddy Layout");
});

test("cards per row follow the width: one on small phones, two on phones, three on tablets and computers", () => {
  assert.equal(cardColumns(280), 1); // 320 px phone
  assert.equal(cardColumns(300), 1); // 340 px phone
  assert.equal(cardColumns(320), 2); // 360 px phone
  assert.equal(cardColumns(372), 2); // 412 px phone
  assert.equal(cardColumns(520), 3); // tablet or computer, the widest column
  assert.equal(cardColumns(2000), 3);
  assert.equal(cardColumns(0), 2); // before the width is known
});

test("large text needs wider cards, so fewer fit in a row", () => {
  assert.equal(cardColumns(320, 1.3), 1);
  assert.equal(cardColumns(520, 1.3), 2);
  assert.equal(cardColumns(520, 3), 1);
});
