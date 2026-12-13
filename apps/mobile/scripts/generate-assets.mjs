// The app icons, made from the one VyapaarMate mark the website uses (assets/brand at the repo root,
// 1254 px). Run again when the mark changes: npm run assets
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const master = path.resolve(root, "../../assets/brand");
const output = path.join(root, "assets", "brand");
const SIZE = 1024;

await mkdir(output, { recursive: true });

/** The mark with its empty margin cut away, `width` pixels wide. */
const mark = (file, width) => sharp(path.join(master, file)).trim({ threshold: 1 }).resize({ width }).png().toBuffer();

/** The mark centred on a square: `background` null keeps it transparent. */
async function square(file, width, background) {
  const art = await mark(file, width);
  const { height } = await sharp(art).metadata();
  return sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: art, left: Math.round((SIZE - width) / 2), top: Math.round((SIZE - height) / 2) }])
    .png();
}

// App Store icons may not be transparent, so they are flattened onto their colour. The customer app
// sits on the website's icon colour, the Business app on black, so an owner tells the two apart.
const LIGHT = "#F8FBF7";
const icon = async (file, background, name) => sharp(await (await square(file, 700, background)).toBuffer()).flatten({ background }).removeAlpha().toFile(path.join(output, name));

// Android adaptive icons: launchers crop to a circle or a squircle inside the middle 66 of 108 dp,
// so the mark stays within that circle (480 px across its widest side at 1024).
const foreground = async (file, name) => (await square(file, 480, null)).toFile(path.join(output, name));

// Themed icons (Android 13+) use only the shape: the mark as one white silhouette.
async function monochrome() {
  const shape = await (await square("mark-on-light.png", 480, null)).toBuffer();
  const alpha = await sharp(shape).extractChannel("alpha").toBuffer();
  return sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: "#FFFFFF" } }).joinChannel(alpha).png().toFile(path.join(output, "adaptive-monochrome.png"));
}

await Promise.all([
  icon("mark-on-light.png", LIGHT, "icon.png"),
  icon("mark-on-dark.png", "#000000", "icon-business.png"),
  foreground("mark-on-light.png", "adaptive-foreground.png"),
  foreground("mark-on-dark.png", "adaptive-foreground-business.png"),
  monochrome(),
]);

console.log(`Generated VyapaarMate app icons in ${output}`);
