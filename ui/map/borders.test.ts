import { test } from "node:test";
import assert from "node:assert/strict";
import { borderLayers, INDIA_VIEW } from "./borders";

test("the map draws no borders: every boundary layer is hidden, and only once", () => {
  const layers = [
    { id: "water", "source-layer": "water" },
    { id: "boundary_2", "source-layer": "boundary" },
    { id: "boundary_disputed", "source-layer": "boundary", layout: { visibility: "visible" } },
    { id: "boundary_3", "source-layer": "boundary", layout: { visibility: "none" } },
    { id: "background" }
  ];
  assert.deepEqual(borderLayers(layers), ["boundary_2", "boundary_disputed"]);
  assert.deepEqual(borderLayers(undefined), []);
});

test("the map stays over India", () => {
  const [[west, south], [east, north]] = INDIA_VIEW;
  for (const [lng, lat] of [[68.1, 23.7], [97.4, 28.2], [77.6, 8.08], [77.1, 35.5], [92.7, 11.6]]) assert.ok(lng > west && lng < east && lat > south && lat < north, `${lat}, ${lng}`);
});
