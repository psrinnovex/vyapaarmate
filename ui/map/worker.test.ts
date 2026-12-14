import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The map's worker is served from public/vendor (same origin, so the CSP allows it). After a MapLibre
// update, copy node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs there again.
test("the map worker served from /vendor is the installed MapLibre's own", () => {
  const served = readFileSync("public/vendor/maplibre-gl-worker.mjs");
  const installed = readFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
  assert.ok(served.equals(installed), "copy maplibre-gl-worker.mjs into public/vendor again");
});
