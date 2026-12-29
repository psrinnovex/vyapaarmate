import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceKm } from "./geo";
import { circleOver, crosses, CORNERS, kmOutside, roundShape, simpler, sqKm, withCorner, type Shape } from "./shape";

const at = (lat: number, lng: number) => ({ lat, lng });
const near = (value: number, wanted: number, slack: number, what = "") => assert.ok(Math.abs(value - wanted) <= slack, `${what} ${value} is not about ${wanted}`);
/** About 2.2 km by 2.2 km in Bengaluru, with a bite out of its north-east. */
const L: Shape = [[12.9, 77.63], [12.92, 77.63], [12.92, 77.64], [12.91, 77.64], [12.91, 77.65], [12.9, 77.65]];

test("a place is inside a shape, or as far from it as its nearest edge", () => {
  assert.equal(kmOutside(L, at(12.905, 77.645)), 0);
  assert.equal(kmOutside(L, at(12.915, 77.635)), 0);
  const bite = at(12.915, 77.645);
  near(kmOutside(L, bite), distanceKm(bite, at(12.915, 77.64)), 0.01, "in the bite");
  near(kmOutside(L, at(12.89, 77.64)), distanceKm(at(12.89, 77.64), at(12.9, 77.64)), 0.01, "south of it");
  near(kmOutside(L, at(12.93, 77.62)), distanceKm(at(12.93, 77.62), at(12.92, 77.63)), 0.01, "past a corner");
  assert.equal(kmOutside([...L].reverse(), at(12.905, 77.645)), 0, "either way round");
});

test("the circle over a shape reaches its every corner", () => {
  const over = circleOver(L);
  assert.deepEqual([over.lat, over.lng].map((n) => n.toFixed(3)), ["12.910", "77.640"]);
  for (const [lat, lng] of L) assert.ok(distanceKm(over, at(lat, lng)) <= over.km + 1e-9);
});

test("a circle as corners is as big as the circle, and ground is counted in square kilometres", () => {
  const round = roundShape({ lat: 12.97, lng: 77.59, km: 2 }, 72);
  near(sqKm(round), Math.PI * 4, 0.05);
  near(kmOutside(round, at(12.97 + 3 / 111.195, 77.59)), 1, 0.01);
  near(sqKm(L), 1.112 * 1.0838 * 3, 0.02);
});

test("a shape whose edges cross is told apart", () => {
  assert.equal(crosses(L), false);
  assert.equal(crosses([[0, 0], [1, 1], [0, 1], [1, 0]]), true);
  assert.equal(crosses([[0, 0], [1, 1], [0, 1]]), false);
});

test("a tap adds a corner where it belongs, in the order people draw", () => {
  let drawn: Shape = [];
  for (const [lat, lng] of L) drawn = withCorner(drawn, at(lat, lng));
  assert.equal(drawn.length, L.length);
  assert.equal(crosses(drawn), false);
  assert.equal(kmOutside(withCorner(L, at(12.89, 77.64)), at(12.895, 77.64)), 0, "a tap outside takes that place in");
  assert.deepEqual(withCorner(L, at(12.89, 77.64)).at(-1), [12.89, 77.64], "on the south edge, between the last corner and the first");
});

test("a long edge from the map is cut down and stays in place", () => {
  const bumpy = roundShape({ lat: 12.91, lng: 77.64, km: 1.5 }, 700).map(([lat, lng], i): [number, number] => [lat + (i % 2) * 0.0001, lng]);
  const kept = simpler(bumpy);
  assert.ok(kept.length <= CORNERS.most && kept.length > 8, `${kept.length} corners`);
  assert.equal(crosses(kept), false);
  near(sqKm(kept) / sqKm(bumpy), 1, 0.03);
  assert.deepEqual(simpler([...L, L[0]]), L, "a closed ring loses only the corner it repeats");
  assert.equal(simpler([[12.9, 77.6], [12.9, 77.61], [12.9, 77.62], [12.91, 77.62], [12.91, 77.6]]).length, 4, "a corner on a straight edge goes");
});
