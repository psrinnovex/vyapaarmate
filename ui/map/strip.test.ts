import assert from "node:assert/strict";
import { test } from "node:test";
import { kmOutside, roundShape, type Shape } from "@/features/shape";
import { around } from "./strip";

const L: Shape = [[12.9, 77.63], [12.92, 77.63], [12.92, 77.64], [12.91, 77.64], [12.91, 77.65], [12.9, 77.65]];
const off = (line: Shape, shape: Shape) => line.map(([lat, lng]) => kmOutside(shape, { lat, lng }));

test("the line around an area is as far from it as asked, everywhere", () => {
  for (const [shape, km] of [[L, 0.5], [L, 0.25], [L, 3], [roundShape({ lat: 16.5, lng: 80.65, km: 1 }, 8), 1]] as [Shape, number][]) {
    const [line, ...holes] = around(shape, km);
    assert.equal(holes.length, 0);
    assert.ok(line.length > 40, `${line.length} points`);
    for (const d of off(line, shape)) assert.ok(Math.abs(d - km) < 0.03, `${d} km, not ${km}`);
    // It goes all the way round: every step is a short one, the last back to the first too.
    line.forEach(([lat, lng], i) => {
      const [toLat, toLng] = line[(i + 1) % line.length];
      assert.ok(Math.hypot(lat - toLat, lng - toLng) < 0.01);
    });
  }
});

test("an area bent into a ring leaves the hole in its middle out", () => {
  const ring = roundShape({ lat: 12.9, lng: 77.6, km: 3 }, 24);
  const inner = roundShape({ lat: 12.9, lng: 77.6, km: 2 }, 24);
  const horseshoe: Shape = [...ring.slice(0, 23), ...inner.slice(0, 23).reverse()];
  const [outer, hole, ...more] = around(horseshoe, 0.5);
  assert.equal(more.length, 0);
  assert.ok(outer.length > hole.length);
  assert.ok(kmOutside(hole, { lat: 12.9, lng: 77.6 }) === 0);
});
