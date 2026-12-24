// The website's copies of the festival icons (public/icons/festival): each theme for both apps, and its
// object alone for the cards; and the Business app's own icon (apps/mobile/assets/brand), which the team
// console shows beside them. Run again when the mark, assets/festival or features/festival-icons.json
// changes: npm run brand:festivals
import { mkdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { APPS, festivalIcon, SHARE, THEMES } from "./icons/compose.mjs";

const out = "public/icons/festival";
const small = (image) => sharp(image).png({ palette: true, quality: 90, effort: 10 }).toBuffer();
await rm(out, { recursive: true, force: true });
for (const folder of [...APPS, "art"]) await mkdir(`${out}/${folder}`, { recursive: true });

await Promise.all(
  Object.entries(THEMES).map(async ([key, theme]) => {
    for (const app of APPS) await writeFile(`${out}/${app}/${key}.png`, await small(await festivalIcon(sharp, app, key, { size: 256, share: SHARE.plain })));
    await writeFile(`${out}/art/${key}.png`, await small(await sharp(`assets/festival/${theme.object}.png`).trim({ threshold: 1 }).resize(160, 160, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()));
  })
);
await writeFile("public/icons/icon-business-192.png", await small(await sharp("apps/mobile/assets/brand/icon-business.png").resize(192, 192).png().toBuffer()));
console.log(`Generated ${Object.keys(THEMES).length} festival icons for each app.`);
