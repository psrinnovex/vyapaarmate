/**
 * Draws a festival's app icon: the VyapaarMate mark with the festival's own object at its corner, on a
 * tile in its colours, light for the customer app and dark for the Business app so the two stay easy to
 * tell apart. Shared by the website's icon files (scripts/generate-festival-icons.mjs) and the phone
 * apps' build (apps/mobile/plugins/with-app-icons.js). `sharp` is passed in, because each of the two
 * has its own copy.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Every festival theme: its name, object, tile colours and sometimes a small second object. */
export const THEMES = JSON.parse(readFileSync(path.join(root, "features/festival-icons.json"), "utf8"));
export const APPS = ["customer", "business"];

const MARKS = { customer: "mark-on-light.png", business: "mark-on-dark.png" };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };
export const tileOf = (app, key) => THEMES[key][app === "business" ? "dark" : "light"];

/** An object from assets/festival, its empty edge cut away, fitting a square of `size`. */
const object = (sharp, name, size) => sharp(path.join(root, "assets/festival", `${name}.png`)).trim({ threshold: 1 }).resize({ width: size, height: size, fit: "inside" }).png().toBuffer();

/** The mark and its objects on a clear square, filling it from side to side. */
async function art(sharp, app, key, size) {
  const theme = THEMES[key];
  const mark = await sharp(path.join(root, "assets/brand", MARKS[app])).trim({ threshold: 1 }).resize({ width: Math.round(size * 0.86) }).png().toBuffer();
  const markHigh = (await sharp(mark).metadata()).height;
  const main = await object(sharp, theme.object, Math.round(size * 0.54));
  const m = await sharp(main).metadata();
  // A ring in the tile's colour keeps the object apart from the mark it overlaps.
  const ring = Math.round(size * 0.03);
  const halo = await sharp(main).extend({ top: ring, bottom: ring, left: ring, right: ring, background: CLEAR }).extractChannel("alpha").blur(ring / 1.6).threshold(24).toBuffer();
  const edge = await sharp({ create: { width: m.width + ring * 2, height: m.height + ring * 2, channels: 3, background: tileOf(app, key) } }).joinChannel(halo).png().toBuffer();
  const left = size - m.width - ring;
  const top = size - m.height - ring;
  const layers = [
    { input: mark, left: 0, top: Math.max(0, Math.round((size - markHigh) / 2 - size * 0.09)) },
    { input: edge, left: left - ring, top: top - ring },
    { input: main, left, top }
  ];
  if (theme.spark) layers.push({ input: await object(sharp, theme.spark, Math.round(size * 0.24)), left: Math.round(size * 0.04), top: Math.round(size * 0.72) });
  return sharp({ create: { width: size, height: size, channels: 4, background: CLEAR } }).composite(layers).png().toBuffer();
}

/** The icon at `size` px with the art across `share` of it; `clear` leaves the tile out (Android's front layer). */
export async function festivalIcon(sharp, app, key, { size, share, clear = false }) {
  const inner = Math.round(size * share);
  const at = Math.round((size - inner) / 2);
  const tile = tileOf(app, key);
  const icon = await sharp({ create: { width: size, height: size, channels: 4, background: clear ? CLEAR : tile } }).composite([{ input: await art(sharp, app, key, inner), left: at, top: at }]).png().toBuffer();
  return clear ? icon : sharp(icon).flatten({ background: tile }).removeAlpha().png().toBuffer();
}

/** How much of the icon the art takes: launchers cut Android's front layer to a circle in its middle. */
export const SHARE = { plain: 0.8, androidFront: 0.48 };
