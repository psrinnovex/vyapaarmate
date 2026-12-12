import { test } from "node:test";
import assert from "node:assert/strict";
import { seedWorld } from "@/features/sync/seed";
import { cartType, orderTypes } from "./data";

const NOW = Date.parse("2026-11-26T04:30:00Z");

test("a cart orders the way the shop takes orders, even when pickup is off", () => {
  const world = seedWorld(NOW);
  const tiffin = Object.values(world.shops).find((s) => s.kind === "tiffin")!;
  const salon = Object.values(world.shops).find((s) => s.kind === "salon")!;
  const eatHereOnly = { ...tiffin, pickup: false, dineIn: true };
  assert.deepEqual(orderTypes(eatHereOnly).map((t) => t.type), ["DINE_IN"]);
  assert.equal(cartType(eatHereOnly, null), "DINE_IN");
  // a pick the shop no longer offers falls back to its first way
  assert.equal(cartType(eatHereOnly, "PICKUP"), "DINE_IN");
  assert.equal(cartType(tiffin, "DINE_IN"), "DINE_IN");
  assert.equal(cartType(tiffin, null), "PICKUP");
  assert.equal(cartType(salon, null), "SERVICE_AT_LOCATION");
});
