import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import sharp from "sharp";
import { hangPictures, piecePicture, piecesOf, sceneOf, shopPicture, shopsOnStreet, shutterPicture, STREET_SHAPE, streetPicture, STRIP_SHADE } from "./festival-street";
import { dayStart, READY_ART, themeName } from "./festivals";
import type { Shop, ShopKind } from "./sync/model";

const near = (name: string, kind: ShopKind, more: Partial<Shop> = {}) => ({ id: name, name, kind, ...more }) as Shop;
const drawn = (path: string) => assert.ok(existsSync(`public${path}`), `${path} is not drawn: npm run brand:scenes`);

test("every theme has its street and every picture on it", () => {
  for (const art of READY_ART) {
    const scene = sceneOf(art);
    assert.ok(scene, art);
    drawn(streetPicture(art));
    hangPictures(scene.hang).forEach(drawn);
    [...scene.pieces, ...(scene.row ? [scene.row] : [])].forEach((name) => drawn(piecePicture(name)));
  }
  for (const light of ["day", "night"] as const) {
    for (const kind of ["tiffin", "kitchen", "bakery", "kirana", "salon", "clinic"] as const) drawn(shopPicture(kind, light));
    drawn(shutterPicture(light));
  }
});

test("the shops are the real ones: the festival's kind first, then the nearest, shut when closed on its day", () => {
  const friday = dayStart("2026-12-25");
  const shops = [near("Sri Sai Tiffins", "tiffin", { holidays: ["2026-12-25"] }), near("Glow Salon", "salon"), near("Fresh Bakes", "bakery")];
  assert.deepEqual(shopsOnStreet(shops, friday, "bakery").map((s) => [s.name, s.closed]), [["Fresh Bakes", false], ["Sri Sai Tiffins", true], ["Glow Salon", false]]);
  assert.equal(shopsOnStreet(shops, dayStart("2026-12-26"), null)[0].closed, false);
  assert.equal(shopsOnStreet(shops, friday, null, 2).length, 2);
});

test("the moving pieces are the same every time, and stay on the street", () => {
  for (const art of READY_ART) {
    const pieces = piecesOf(sceneOf(art));
    assert.deepEqual(pieces, piecesOf(sceneOf(art)));
    assert.ok(pieces.length <= 14, art);
    for (const p of pieces) assert.ok(p.x >= 0 && p.x < 1 && p.y > 0 && p.y < 0.8 && p.into <= p.lasts, art);
  }
});

const light = ([r, g, b]: number[]) => {
  const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
};

test("the words can be read on every sky", async () => {
  // As low as the title and the line reach: the customers' street on a phone and a desktop, and the owner's lower strip.
  const places = [
    { w: 358, h: 288, left: 16, top: 44, width: 242, height: 72, strip: false },
    { w: 1100, h: 288, left: 24, top: 52, width: 440, height: 60, strip: false },
    { w: 358, h: 176, left: 16, top: 44, width: 222, height: 92, strip: true },
    { w: 1000, h: 176, left: 24, top: 44, width: 440, height: 58, strip: true },
  ];
  const hard: string[] = [];
  for (const art of READY_ART)
    for (const { w, h, strip, ...words } of places) {
      const tall = Math.round(Math.max(h, w / STREET_SHAPE));
      const wide = Math.round(tall * STREET_SHAPE);
      const seen = sharp(await sharp(`public${streetPicture(art)}`).resize(wide, tall).extract({ left: Math.floor((wide - w) / 2), top: tall - h, width: w, height: h }).png().toBuffer());
      const { data } = await seen.extract(words).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      // By patches of 12 px, so a cloud under one word counts as much as the whole sky. A lone star doesn't.
      const patches = new Map<string, number[]>();
      for (let i = 0; i < data.length; i += 3) {
        const x = (words.left + ((i / 3) % words.width)) / w;
        const shade = strip ? STRIP_SHADE.much * Math.min(1, (1 - x) / (1 - STRIP_SHADE.until)) : 0;
        const l = light([0, 1, 2].map((c) => data[i + c] * (1 - shade) + parseInt(sceneOf(art).sky[0].slice(1 + c * 2, 3 + c * 2), 16) * shade));
        const patch = `${Math.floor(((i / 3) % words.width) / 12)} ${Math.floor(i / 3 / words.width / 12)}`;
        patches.set(patch, patches.get(patch) ?? []);
        patches.get(patch)!.push(sceneOf(art).light === "day" ? (l + 0.05) / 0.05 : 1.05 / (l + 0.05));
      }
      const least = Math.min(...[...patches.values()].map((seen) => seen.sort((a, b) => a - b)[Math.floor(seen.length / 2)]));
      if (least < 4.5) hard.push(`${themeName(art)} at ${w} x ${h}: ${least.toFixed(1)}`);
    }
  assert.deepEqual(hard, []);
});
