import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * Order tokens start again each day, so a link built from a token opens the newest order with that
 * number, which for an earlier day's order is a different one. Console links name the order's id.
 */
test("console screens link to an order by its id, never by its daily token", () => {
  const root = join(import.meta.dirname, "..");
  const files = [...readdirSync(root).map((f) => join(root, f)), ...readdirSync(import.meta.dirname).map((f) => join(import.meta.dirname, f))].filter((f) => f.endsWith(".tsx"));
  assert.ok(files.length > 20, "found the console screens");
  const bad = files.filter((f) => /\/console\/orders\/\$\{[^}]*\btoken\}/.test(readFileSync(f, "utf8")));
  assert.deepEqual(bad.map((f) => f.slice(root.length + 1)), []);
});
