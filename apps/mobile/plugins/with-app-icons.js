const { AndroidConfig, IOSConfig, withAndroidColors, withAndroidManifest, withDangerousMod, withXcodeProject } = require("expo/config-plugins");
const { mkdir, writeFile } = require("node:fs/promises");
const path = require("node:path");
const themes = require("../../../features/festival-icons.json");

/**
 * Builds every festival's icon into the app, so the home screen can show it (modules/app-icon). Phones
 * only switch between icons that came with the app.
 *
 * - Android: the launcher entry moves from MainActivity to one activity-alias per icon, and only the
 *   everyday one is on.
 * - iPhone: one alternate icon per theme in the asset catalogue.
 *
 * Never take a theme out of features/festival-icons.json once an app has shipped with it: a phone
 * showing that icon would lose the app from its home screen with the update.
 */

const KEYS = Object.keys(themes);
const snake = (key) => key.replaceAll("-", "_");
const res = (key) => `ic_festival_${snake(key)}`;

const LAUNCHER = "android.intent.category.LAUNCHER";
const MAIN = "android.intent.action.MAIN";
const opensFromHome = (filter) => filter.action?.some((a) => a.$["android:name"] === MAIN) && filter.category?.some((c) => c.$["android:name"] === LAUNCHER);

/** Moves the launcher entry from MainActivity to the aliases; running it again changes nothing. */
function addAliases(manifest, identity) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const main = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  main["intent-filter"] = (main["intent-filter"] ?? []).filter((filter) => !opensFromHome(filter));
  const alias = (name, icon, round, enabled) => ({
    $: { "android:name": `${identity}.Icon_${name}`, "android:targetActivity": ".MainActivity", "android:enabled": String(enabled), "android:exported": "true", "android:icon": icon, "android:roundIcon": round },
    "intent-filter": [{ action: [{ $: { "android:name": MAIN } }], category: [{ $: { "android:name": LAUNCHER } }] }],
  });
  const others = (app["activity-alias"] ?? []).filter((a) => !a.$["android:name"].startsWith(`${identity}.Icon_`));
  app["activity-alias"] = [
    ...others,
    alias("everyday", "@mipmap/ic_launcher", "@mipmap/ic_launcher_round", true),
    ...KEYS.map((key) => alias(snake(key), `@mipmap/${res(key)}`, `@mipmap/${res(key)}`, false)),
  ];
  return manifest;
}

/** A few at a time: each icon is several images laid over each other. */
async function each(list, make) {
  const left = [...list];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let key = left.shift(); key; key = left.shift()) await make(key);
  }));
}

const drawing = async () => ({ sharp: require("sharp"), ...(await import("../../../scripts/icons/compose.mjs")) });

async function androidIcons(platformRoot, app) {
  const { sharp, festivalIcon, SHARE } = await drawing();
  const folder = (name) => path.join(platformRoot, "app/src/main/res", name);
  await Promise.all(["mipmap-xxxhdpi", "mipmap-anydpi-v26"].map((name) => mkdir(folder(name), { recursive: true })));
  await each(KEYS, async (key) => {
    const plain = await festivalIcon(sharp, app, key, { size: 192, share: SHARE.plain });
    const corner = Buffer.from('<svg width="192" height="192"><rect width="192" height="192" rx="40"/></svg>');
    const front = await festivalIcon(sharp, app, key, { size: 432, share: SHARE.androidFront, clear: true });
    await Promise.all([
      // Android 7: one picture with its own corners. Android 8 and up: a front layer on the theme's colour.
      sharp(plain).ensureAlpha().composite([{ input: corner, blend: "dest-in" }]).webp({ quality: 90 }).toFile(path.join(folder("mipmap-xxxhdpi"), `${res(key)}.webp`)),
      sharp(front).webp({ quality: 90 }).toFile(path.join(folder("mipmap-xxxhdpi"), `${res(key)}_front.webp`)),
      writeFile(
        path.join(folder("mipmap-anydpi-v26"), `${res(key)}.xml`),
        `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n  <background android:drawable="@color/${res(key)}"/>\n  <foreground android:drawable="@mipmap/${res(key)}_front"/>\n  <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n</adaptive-icon>\n`,
      ),
    ]);
  });
}

const CATALOGUE = JSON.stringify({ images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }], info: { author: "expo", version: 1 } }, null, 2);

async function appleIcons(projectRoot, app) {
  const { sharp, festivalIcon, SHARE } = await drawing();
  const catalogue = path.join(IOSConfig.Paths.getSourceRoot(projectRoot), "Images.xcassets");
  await each(KEYS, async (key) => {
    const folder = path.join(catalogue, `Icon-${key}.appiconset`);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, "icon.png"), await festivalIcon(sharp, app, key, { size: 1024, share: SHARE.plain }));
    await writeFile(path.join(folder, "Contents.json"), CATALOGUE);
  });
}

module.exports = function withAppIcons(config, { variant }) {
  config = withAndroidManifest(config, (next) => {
    next.modResults = addAliases(next.modResults, next.android.package);
    return next;
  });
  config = withAndroidColors(config, (next) => {
    for (const key of KEYS) next.modResults = AndroidConfig.Colors.assignColorValue(next.modResults, { name: res(key), value: themes[key][variant === "business" ? "dark" : "light"] });
    return next;
  });
  config = withDangerousMod(config, ["android", async (next) => (await androidIcons(next.modRequest.platformProjectRoot, variant), next)]);
  config = withDangerousMod(config, ["ios", async (next) => (await appleIcons(next.modRequest.projectRoot, variant), next)]);
  return withXcodeProject(config, (next) => {
    const project = next.modResults;
    for (const build of Object.values(project.pbxXCBuildConfigurationSection())) {
      if (build.buildSettings?.ASSETCATALOG_COMPILER_APPICON_NAME) build.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = `"${KEYS.map((key) => `Icon-${key}`).join(" ")}"`;
    }
    return next;
  });
};
module.exports.addAliases = addAliases;
