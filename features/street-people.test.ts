import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { piecePicture } from "./festival-street";
import { LAYERS, PERSON_SHAPE, personPicture } from "./street-people";

test("every layer of both people is drawn, all of one size so they lie over each other", async () => {
  for (const who of ["keeper", "seeker"] as const)
    for (const layer of LAYERS) {
      const path = `public${personPicture(who, layer)}`;
      assert.ok(existsSync(path), `${path} is not drawn: npm run brand:scenes -- people`);
      const { width, height, hasAlpha } = await sharp(path).metadata();
      assert.equal(width / height, PERSON_SHAPE, path);
      assert.equal(hasAlpha, true, path);
    }
  assert.ok(existsSync(`public${piecePicture("map-pin")}`));
});
