// Puts the everyday icon the VyapaarMate team uploaded (team console, Icon and festivals) into the app
// being built, so the home screen shows it from this version on. Runs in the build machines only (EAS:
// eas-build-post-install, GitHub: android-apk.yml), because it writes over assets/brand; npm run assets
// makes VyapaarMate's own icons again. Without an uploaded icon, or a connection, the build keeps ours.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const API = process.env.EXPO_PUBLIC_API_URL ?? "https://www.vyapaarmate.com";
const business = process.env.APP_VARIANT === "business";
const brand = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/brand");
const end = business ? "-business.png" : ".png";

async function get(address) {
  const res = await fetch(`${API}${address}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${address} answered ${res.status}`);
  return res;
}

try {
  const icon = (await (await get("/api/v2/platform")).json()).icons?.[business ? "business" : "customer"];
  if (!icon) {
    console.log("App icon: VyapaarMate's own");
  } else {
    if (!/^m_[0-9a-f]+\.\d+x\d+\.[0-9a-f]{6}$/.test(icon)) throw new Error("the icon's name is not one this script knows");
    const picture = await sharp(Buffer.from(await (await get(`/api/v2/icon/${icon}/1024.png`)).arrayBuffer())).resize(1024, 1024).removeAlpha().png().toBuffer();
    // Android shows the middle two thirds of the front layer; the picture's edges carry on outwards.
    const front = await sharp(picture).resize(682, 682).extend({ top: 171, bottom: 171, left: 171, right: 171, extendWith: "copy" }).png().toBuffer();
    await Promise.all([writeFile(path.join(brand, `icon${end}`), picture), writeFile(path.join(brand, `adaptive-foreground${end}`), front)]);
    console.log("App icon: the team's picture");
  }
} catch (error) {
  console.warn(`App icon: kept VyapaarMate's own, because ${error.message}`);
}
